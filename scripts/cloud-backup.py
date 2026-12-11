"""Verify a remote application backup by restoring it into an owned local test DB."""

import hashlib
import json
import os
import re
import secrets
import subprocess
from datetime import UTC, datetime
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict, make_conninfo
from vigia_api.migrations import available
from vigia_api.remote_objects import SupabaseObjectStore

root = Path.cwd().resolve()
remote = os.environ["VIGIA_DATABASE_URL"]
local = os.environ["VIGIA_LOCAL_RESTORE_URL"]
remote_info, local_info = conninfo_to_dict(remote), conninfo_to_dict(local)
state = json.loads(
    (root / "data/runtime/local-postgres/vigia-cluster.json").read_text()
)
assert (
    state["owner"] == "vigia-local-h09"
    and local_info["host"] == "127.0.0.1"
    and int(local_info["port"]) == state["port"]
)
project = os.environ["VIGIA_STORAGE_URL"].rstrip("/").split("//", 1)[1].split(".", 1)[0]
assert re.fullmatch("[a-z0-9]{20}", project)
assert (
    remote_info["user"] == "postgres." + project
    and remote_info["sslmode"] == "verify-full"
)
stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
out = root / "data/runtime/backups" / ("supabase-" + stamp)
out.mkdir(parents=True, exist_ok=False)
name = "vigia_test_cloud_restore_" + secrets.token_hex(6)
target = make_conninfo(local, dbname=name)


def snapshot(url):
    with psycopg.connect(url, prepare_threshold=None, connect_timeout=12) as db:
        db.execute("SET TIME ZONE 'UTC'")
        result = {}
        for (table,) in db.execute(
            "SELECT tablename FROM pg_tables WHERE schemaname='vigia' ORDER BY tablename"
        ).fetchall():
            rows = db.execute(
                sql.SQL("SELECT row_to_json(t)::text FROM vigia.{} t").format(
                    sql.Identifier(table)
                )
            ).fetchall()
            values = sorted(
                json.dumps(json.loads(row[0]), sort_keys=True, separators=(",", ":"))
                for row in rows
            )
            result[table] = {
                "rows": len(rows),
                "sha256": hashlib.sha256("\n".join(values).encode()).hexdigest(),
            }
        return result


def pg(binary, args, connection):
    info = conninfo_to_dict(connection)
    env = {
        **os.environ,
        **{
            "PG" + key.upper(): info[key]
            for key in ("host", "port", "user", "password", "dbname")
            if key in info
        },
    }
    env["PGDATABASE"] = info["dbname"]
    env.pop("PGDBNAME", None)
    if info.get("sslmode"):
        env["PGSSLMODE"] = info["sslmode"]
    if info.get("sslrootcert"):
        env["PGSSLROOTCERT"] = info["sslrootcert"]
    r = subprocess.run(
        [
            str(Path(state["bin"]) / (binary + (".exe" if os.name == "nt" else ""))),
            *args,
        ],
        check=False,
        env=env,
        capture_output=True,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    (out / (binary + ".private.log")).write_bytes(r.stderr)
    assert r.returncode == 0, binary + " failed; private log retained."


with psycopg.connect(remote, prepare_threshold=None, connect_timeout=12) as db:
    source_versions = [
        row[0]
        for row in db.execute(
            "SELECT version FROM vigia.schema_migrations ORDER BY version"
        )
    ]
known = dict(available())
assert source_versions and source_versions == list(known)[: len(source_versions)], (
    "Source migration sequence is not supported by this backup tool."
)
before = snapshot(remote)
pg(
    "pg_dump",
    ["--schema=vigia", "--format=custom", "--file", str(out / "vigia.dump")],
    remote,
)
store = SupabaseObjectStore(
    os.environ["VIGIA_STORAGE_URL"],
    os.environ["VIGIA_STORAGE_BUCKET"],
    os.environ["VIGIA_STORAGE_KEY"],
)
with psycopg.connect(remote, prepare_threshold=None, connect_timeout=12) as db:
    names = [
        r[0]
        for r in db.execute(
            "SELECT name FROM storage.objects WHERE bucket_id=%s ORDER BY name",
            (os.environ["VIGIA_STORAGE_BUCKET"],),
        )
    ]
objects = {}
for path in names:
    assert re.fullmatch("sha256/[a-f0-9]{64}", path)
    digest = path.split("/")[1]
    raw = store.get(
        "supabase-objects://" + os.environ["VIGIA_STORAGE_BUCKET"] + "/" + path
    )
    assert hashlib.sha256(raw).hexdigest() == digest
    destination = out / "objects" / digest
    destination.parent.mkdir(exist_ok=True)
    destination.write_bytes(raw)
    assert hashlib.sha256(destination.read_bytes()).hexdigest() == digest
    objects[digest] = {"bytes": len(raw)}
assert snapshot(remote) == before, (
    "Source changed during backup; retry a consistent checkpoint."
)
with psycopg.connect(local, autocommit=True) as db:
    assert not db.execute(
        "SELECT 1 FROM pg_database WHERE datname=%s", (name,)
    ).fetchone()
    db.execute(
        sql.SQL("CREATE DATABASE {} TEMPLATE template0").format(sql.Identifier(name))
    )
try:
    # Supabase's pg_attver column metadata is not supported by vanilla PostgreSQL.
    # Reconstruct the application schema from its versioned migrations and restore
    # original data without rewriting the original custom-format provider backup.
    # Restore the exact source schema, including when code is ahead of live migrations.
    # Applying all locally available migrations could add columns absent from the dump.
    with psycopg.connect(target, autocommit=True) as db:
        for version in source_versions:
            db.execute(known[version].read_text(encoding="utf-8"))
    with psycopg.connect(target) as db:
        db.execute("TRUNCATE vigia.schema_migrations")
    pg(
        "pg_restore",
        [
            "--data-only",
            "--disable-triggers",
            "--exit-on-error",
            "--single-transaction",
            "--no-owner",
            "--no-acl",
            "--dbname",
            name,
            str(out / "vigia.dump"),
        ],
        target,
    )
    assert snapshot(target) == before, "Restored data does not match source."
    with psycopg.connect(target) as db:
        assert (
            db.execute(
                "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace "
                "WHERE n.nspname='vigia' AND c.relkind='r' AND NOT c.relrowsecurity"
            ).fetchone()[0]
            == 0
        )
    result = {
        "checked_at": datetime.now(UTC).isoformat(),
        "remote_source": True,
        "restored_to_owned_local_test_database": True,
        "all_tables_matching": len(before),
        "rows_matching": sum(v["rows"] for v in before.values()),
        "objects_backed_up_and_hash_verified": len(objects),
        "dump_bytes": (out / "vigia.dump").stat().st_size,
        "dump_sha256": hashlib.sha256((out / "vigia.dump").read_bytes()).hexdigest(),
        "rls_restored": True,
        "remote_source_modified": False,
        "local_usual_database_modified": False,
        "runtime_role_grants_restored": False,
        "schema_from_versioned_migrations": True,
        "vendor_column_metadata_not_applied_locally": ["pg_attver"],
        "restoration_scope": (
            "versioned application schema plus original data and object hashes; "
            "original provider dump retained unchanged"
        ),
    }
    (out / "manifest.json").write_text(
        json.dumps({"result": result, "tables": before, "objects": objects}, indent=2)
        + "\n"
    )
    Path("tmp/cloud-backup-result.json").write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps(result))
finally:
    with psycopg.connect(local, autocommit=True) as db:
        active = db.execute(
            "SELECT count(*) FROM pg_stat_activity WHERE datname=%s", (name,)
        ).fetchone()[0]
        assert not active, "Restore DB has unexpected clients; not dropping it."
        db.execute(sql.SQL("DROP DATABASE {}").format(sql.Identifier(name)))
