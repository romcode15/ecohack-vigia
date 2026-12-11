"""Real HTTP between independent restored API/worker directories and isolated PostgreSQL.

Storage is a local protocol fixture, not a configured Supabase account. Weather is a pinned
historical input; no operational/predictive validation is claimed.
"""

import os
import shutil
import socket
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import httpx
import pytest
from test_h09_local import pgstore as pgstore
from test_storage_parity import postgres_schema as postgres_schema

from vigia_api.config import REPO_ROOT
from vigia_api.runtime_bundle import build_bundle, restore_bundle
from vigia_api.timeutil import load_json


@pytest.fixture
def object_server():
    objects = {}
    lock = threading.Lock()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            assert self.headers.get("apikey") == "test-local-only-key"
            assert self.headers.get("x-upsert") == "false"
            data = self.rfile.read(int(self.headers["Content-Length"]))
            key = self.path.rsplit("/", 1)[-1]
            with lock:
                status = 409 if key in objects else 201
                if status == 201:
                    objects[key] = data
            self.send_response(status)
            self.end_headers()

        def do_GET(self):
            assert self.headers.get("apikey") == "test-local-only-key"
            key = self.path.rsplit("/", 1)[-1]
            with lock:
                data = objects.get(key)
            self.send_response(404 if data is None else 200)
            self.end_headers()
            if data is not None:
                self.wfile.write(data)

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}", objects
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)


def test_separate_worker_publishes_and_api_reads_without_worker_disk(
    tmp_path, reference_inputs, pgstore, object_server
):
    runtimes = {}
    for profile in ["api", "worker"]:
        archive = tmp_path / f"{profile}.zip"
        built = build_bundle(profile, archive)
        root = tmp_path / profile
        restore_bundle(archive, root, built["sha256"])
        runtimes[profile] = root
    worker = runtimes["worker"]
    source = REPO_ROOT / reference_inputs["basin_capture"]
    replay = worker / "data/evidence/basin-weather" / source.name
    replay.mkdir(parents=True)
    for file in source.iterdir():
        if file.name in {"inputs.json", "capture.json"} or file.name.startswith("batch-"):
            shutil.copyfile(file, replay / file.name)
    reference = load_json((replay / "inputs.json").read_bytes())["reference_time"]
    env = {name: value for name, value in os.environ.items() if not name.startswith("VIGIA_")}
    env.update(
        VIGIA_DATABASE_URL=pgstore._url,
        VIGIA_CHANNEL="publico",
        VIGIA_OBJECT_BACKEND="supabase",
        VIGIA_STORAGE_URL=object_server[0],
        VIGIA_STORAGE_BUCKET="test-private",
        VIGIA_STORAGE_KEY="test-local-only-key",
        VIGIA_CODE_REVISION="a" * 40,
        VIGIA_TEST_REFERENCE=reference,
    )
    code = """import sys
from pathlib import Path
from vigia_api.config import Settings
from vigia_api.preventive import build_indices
from vigia_api.publication import refresh_shared
from vigia_api.storage import open_storage
from vigia_api.timeutil import load_json,instant
source=Path(sys.argv[1]);ref=load_json((source/'inputs.json').read_bytes())['reference_time']
store=open_storage(Settings.from_env(component='worker'));store.initialize()
def build():
 result=build_indices(source)
 return ref,result['run'],str(source/'inputs.json')
result=refresh_shared(store,clock=lambda:instant(ref),builder=build)
assert result['status']=='published'
print(result['run'])"""
    result = subprocess.run(
        [sys.executable, "-c", code, str(replay)],
        cwd=worker,
        env={**env, "VIGIA_DATA_ROOT": str(worker), "PYTHONPATH": str(worker / "src")},
        capture_output=True,
        text=True,
        timeout=240,
    )
    assert result.returncode == 0, result.stderr
    run = result.stdout.strip().splitlines()[-1]
    assert object_server[1]
    api = runtimes["api"]
    assert not list(api.rglob("*.tif")) and not (api / "data/evidence/preventive").exists()
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    server_code = """import os
import uvicorn
from vigia_api.config import Settings
from vigia_api.main import create_app
from vigia_api.timeutil import instant
app=create_app(Settings.from_env(),clock=lambda:instant(os.environ['VIGIA_TEST_REFERENCE']))
uvicorn.run(app,host='127.0.0.1',port=int(os.environ['VIGIA_TEST_PORT']),log_level='error')"""
    with (tmp_path / "api.log").open("w", encoding="utf-8") as log:
        process = subprocess.Popen(
            [sys.executable, "-c", server_code],
            cwd=api,
            env={
                **env,
                "VIGIA_DATA_ROOT": str(api),
                "PYTHONPATH": str(api / "src"),
                "VIGIA_TEST_PORT": str(port),
            },
            stdout=log,
            stderr=log,
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
        )
        try:
            base = f"http://127.0.0.1:{port}"
            with httpx.Client(timeout=3) as client:
                for _ in range(100):
                    if process.poll() is not None:
                        pytest.fail("La API aislada no arrancó; revisar api.log de esta prueba.")
                    try:
                        if client.get(base + "/health").status_code == 200:
                            break
                    except httpx.HTTPError:
                        pass
                    time.sleep(0.1)
                else:
                    pytest.fail("La API aislada no respondió.")
                assert client.get(base + "/ready").status_code == 503
                assert client.get(base + "/api/v1/risk/current").status_code == 503
                assert client.get(base + "/api/v1/pilot/latest-replay").json()["run"] == run
                for hazard in ["flood", "landslide"]:
                    for hours in [6, 24]:
                        response = client.get(
                            base + f"/api/v1/replays/{run}/risk-cells",
                            params={"hazard": hazard, "horizon_hours": hours},
                        )
                        assert response.status_code == 200
                        assert (
                            response.content
                            == (
                                worker
                                / "data/evidence/preventive"
                                / run
                                / f"{hazard}-{hours}h.geojson"
                            ).read_bytes()
                        )
                assert (
                    client.get(base + "/api/v1/reports?data_mode=demonstration").status_code == 422
                )
        finally:
            process.terminate()
            process.wait(timeout=15)
