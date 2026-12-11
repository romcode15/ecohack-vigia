"""Real UI/API/PostgreSQL acceptance in an owned temporary DB, with controlled incidents."""

import json
import os
import secrets
import socket
import subprocess
import threading
import time
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import httpx
import psycopg
import uvicorn
from psycopg import sql

from vigia_api.config import Settings
from vigia_api.governance import Governance
from vigia_api.main import create_app
from vigia_api.migrations import migrate
from vigia_api.report_territory import reporting_cells
from vigia_api.timeutil import iso, utc_now


def main():
    root = Path.cwd().resolve()
    source = os.environ.get("VIGIA_TEST_DATABASE_URL") or Settings.from_env().database_url
    if not source:
        raise ValueError("Configure local PostgreSQL or a vigia_test database first.")
    parsed = urlsplit(source)
    if parsed.scheme not in {"postgres", "postgresql"} or parsed.hostname not in {"127.0.0.1", "localhost"}:
        raise ValueError("Acceptance only uses loopback PostgreSQL, never a remote project.")
    if os.environ.get("VIGIA_TEST_DATABASE_URL"):
        if not parsed.path.lstrip("/").startswith("vigia_test"):
            raise ValueError("Test database must be named vigia_test*.")
    else:
        state = json.loads((root / "data/runtime/local-postgres/vigia-cluster.json").read_text())
        if state["owner"] != "vigia-local-h09" or parsed.port != state["port"] or parsed.path != "/vigia_dev":
            raise ValueError("The configured database is not the project's owned local cluster.")
    for port in (18781, 18782):
        with socket.socket() as sock:
            # A preceding Linux browser server can leave TIME_WAIT sockets after
            # closing. Reuse that inactive address, but still reject a listener.
            # Windows REUSEADDR has different sharing semantics: keep its guard.
            if os.name != "nt":
                sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            sock.bind(("127.0.0.1", port))
    stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ") + "-" + secrets.token_hex(3)
    out = root / "tmp/f4-local" / stamp
    out.mkdir(parents=True, exist_ok=False)
    name = "vigia_test_f4_" + stamp.replace("-", "_").lower()
    target = urlunsplit(parsed._replace(path="/" + name))
    with psycopg.connect(source, autocommit=True) as db:
        if db.execute("SELECT 1 FROM pg_database WHERE datname=%s", (name,)).fetchone():
            raise ValueError("Acceptance database already exists.")
        db.execute(sql.SQL("CREATE DATABASE {} TEMPLATE template0").format(sql.Identifier(name)))
    server, thread, web = None, None, None
    flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
    try:
        migrate(target)
        app = create_app(Settings(database_url=target, objects_path=out / "objects", channel="publico",
                                  allowed_origins=("http://127.0.0.1:18781",)))
        server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=18782,
                                              access_log=False, log_level="warning"))
        thread = threading.Thread(target=server.run, daemon=True)
        thread.start()
        with httpx.Client(base_url="http://127.0.0.1:18782", timeout=10) as http:
            for _ in range(100):
                try:
                    if http.get("/health").status_code == 200:
                        break
                except httpx.HTTPError:
                    pass
                time.sleep(0.1)
            else:
                raise AssertionError("The owned API did not start.")
            password = secrets.token_urlsafe(24)
            Governance(app.state.store).create_user("f4_admin", password, iso(utc_now()))
            cell = sorted(reporting_cells())[100]
            response = http.post("/api/v1/reports", json={
                "hazard": "road", "description": "CONTROLLED F4 acceptance fixture. Not a real closure.",
                "cell_id": cell, "reported_at": iso(utc_now()), "data_mode": "real",
            })
            assert response.status_code == 201
            report = response.json()["report_id"]
            with (out / "web.log").open("wb") as log:
                web = subprocess.Popen(["node", "scripts/citizen-web-server.mjs"],
                                       stdout=log, stderr=log, creationflags=flags)
            for _ in range(100):
                try:
                    if httpx.get("http://127.0.0.1:18781", timeout=1).status_code == 200:
                        break
                except httpx.HTTPError:
                    pass
                time.sleep(0.1)
            else:
                raise AssertionError("The owned web server did not start.")
            env = {key: value for key, value in os.environ.items()
                   if not any(word in key.upper() for word in ("DATABASE", "STORAGE_KEY", "GEMINI", "TOKEN"))}
            env.update(F4_TEST_OUTPUT=str(out), F4_TEST_PASSWORD=password, F4_TEST_REPORT=report,
                       F4_TEST_CELL=cell, F4_TEST_FAVORITES_KEY="vigia-demo:favorites:v1")
            child = subprocess.run(["node", "scripts/check-f4-browser.mjs"], env=env,
                                   capture_output=True, creationflags=flags, timeout=240)
            (out / "browser.stdout.log").write_bytes(child.stdout)
            (out / "browser.stderr.log").write_bytes(child.stderr)
            assert child.returncode == 0, "Browser failed; inspect private logs in tmp/f4-local."
            with app.state.store._connect() as db:
                assert db.execute("SELECT count(*) AS n FROM vigia.installations").fetchone()["n"] == 0
                assert db.execute("SELECT count(*) AS n FROM vigia.notification_outbox").fetchone()["n"] == 0
                incident = db.execute("SELECT * FROM vigia.incidents").fetchone()
                assert incident["attention"] == "resolved" and incident["review_state"] == "withdrawn"
                assert db.execute("SELECT count(*) AS n FROM vigia.incident_reviews").fetchone()["n"] == 1
                assert db.execute("SELECT count(*) AS n FROM vigia.incident_status_events").fetchone()["n"] == 3
            assert http.get("/api/v1/incidents").json()["incidents"] == []
            assert http.get("/api/v1/reports?data_mode=real").json()["reports"] == []
        receipt = json.loads((out / "browser-result.json").read_text())
        receipt.update(checked_at=iso(utc_now()), actual_postgres=True, controlled_incident_inputs=True,
                       isolated_test_database=True, main_database_not_used_for_reports=True,
                       provider_requests_sent=0, cloud_acceptance=False)
        (out / "result.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf8")
        print(json.dumps({"receipt": str((out / "result.json").relative_to(root)), **receipt}))
    finally:
        if web:
            web.terminate()
            web.wait(timeout=10)
        if server:
            server.should_exit = True
            thread.join(timeout=10)
            if thread.is_alive():
                raise RuntimeError("Owned API did not stop; acceptance database retained.")
        assert name.startswith("vigia_test_f4_") and name != parsed.path.lstrip("/")
        with psycopg.connect(source, autocommit=True) as db:
            db.execute(sql.SQL("DROP DATABASE {}").format(sql.Identifier(name)))


if __name__ == "__main__":
    main()
