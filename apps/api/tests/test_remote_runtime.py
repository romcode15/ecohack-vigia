import hashlib
import os
import subprocess
import sys
import zipfile

import httpx
import pytest
from fastapi.testclient import TestClient

from vigia_api.config import Settings
from vigia_api.main import create_app
from vigia_api.objects import ObjectIntegrityError
from vigia_api.remote_objects import SupabaseObjectStore
from vigia_api.runtime_bundle import build_bundle, restore_bundle
from vigia_api.storage_errors import StorageUnavailable


def remote_config(**changes):
    return Settings(
        **{
            "runtime_target": "remote",
            "channel": "publico",
            "risk_mode": "operational",
            "database_url": "postgresql://test:unused@db.example.test/vigia",
            "object_backend": "supabase",
            "storage_url": "https://objects.example.test",
            "storage_bucket": "vigia-private",
            "storage_key": "test-not-a-real-key",
            "allowed_origins": ("https://app.example.test",),
            "code_revision": "a" * 40,
            **changes,
        }
    )


@pytest.mark.parametrize(
    "changes",
    [
        {"database_url": None},
        {"object_backend": "local"},
        {"storage_key": None},
        {"storage_bucket": None},
        {"storage_url": "http://127.0.0.1:1234"},
        {"channel": "interno"},
        {"risk_mode": "demo"},
        {"code_revision": None},
        {"allowed_origins": ()},
        {"allowed_origins": ("http://localhost:8081",)},
        {"allowed_origins": ("https://user:password@app.example.test",)},
        {"allowed_origins": ("https://app.example.test/path",)},
        {"allowed_origins": ("https://*.example.test",)},
        {"storage_url": "https://user:password@objects.example.test"},
    ],
)
def test_remote_configuration_fails_closed(changes):
    with pytest.raises(ValueError):
        remote_config(**changes)


def test_remote_secrets_not_in_repr_and_worker_connection_is_separate(monkeypatch):
    config = remote_config()
    assert config.storage_key not in repr(config)
    assert "test:unused" not in repr(config)
    monkeypatch.setenv("VIGIA_DATABASE_URL", "postgresql://api@localhost/vigia_test_api")
    monkeypatch.setenv(
        "VIGIA_WORKER_DATABASE_URL", "postgresql://worker@localhost/vigia_test_worker"
    )
    assert Settings.from_env().database_url.endswith("vigia_test_api")
    assert Settings.from_env(component="worker").database_url.endswith("vigia_test_worker")


def object_service():
    objects = {}

    def handler(request):
        assert request.headers["authorization"] == "Bearer test-not-a-real-key"
        assert request.headers["apikey"] == "test-not-a-real-key"
        key = request.url.path.rsplit("/", 1)[-1]
        if request.method == "POST":
            assert request.headers["x-upsert"] == "false"
            if key in objects:
                return httpx.Response(409)
            objects[key] = request.content
            return httpx.Response(201)
        return httpx.Response(200, content=objects[key]) if key in objects else httpx.Response(404)

    return objects, httpx.Client(transport=httpx.MockTransport(handler))


def test_external_object_contract_duplicate_corruption_and_foreign_uri():
    objects, client = object_service()
    store = SupabaseObjectStore(
        "https://objects.example.test", "vigia-private", "test-not-a-real-key", client=client
    )
    raw = b'{"real_source_capture": 12}'
    uri = store.put(raw)
    assert store.get(uri) == raw and store.put(raw) == uri and len(objects) == 1
    assert "test-not-a-real-key" not in repr(store)
    objects[hashlib.sha256(raw).hexdigest()] = b"changed"
    with pytest.raises(ObjectIntegrityError):
        store.get(uri)
    with pytest.raises(ObjectIntegrityError):
        store.put(raw)
    for other in [
        uri.replace("vigia-private", "another-bucket"),
        "local-objects://sha256/abc",
        "https://attacker.test/path",
        uri + "/../secret",
    ]:
        with pytest.raises(ObjectIntegrityError):
            store.get(other)


@pytest.mark.parametrize("status", [302, 401, 403, 404, 429, 500])
def test_external_errors_are_sanitized_and_do_not_fall_back(status, tmp_path):
    client = httpx.Client(
        transport=httpx.MockTransport(
            lambda request: httpx.Response(status, text="private-provider-detail-secret")
        )
    )
    store = SupabaseObjectStore(
        "https://objects.example.test", "vigia-private", "test-not-a-real-key", client=client
    )
    with pytest.raises(StorageUnavailable) as error:
        store.put(b"source")
    assert "private-provider" not in str(error.value)
    assert list(tmp_path.iterdir()) == []


def test_external_timeouts_and_size_limits():
    def timeout(request):
        raise httpx.ReadTimeout("key=private-value", request=request)

    store = SupabaseObjectStore(
        "https://objects.example.test",
        "vigia-private",
        "key",
        client=httpx.Client(transport=httpx.MockTransport(timeout)),
    )
    with pytest.raises(StorageUnavailable, match="guardar"):
        store.put(b"data")
    client = httpx.Client(
        transport=httpx.MockTransport(lambda req: httpx.Response(200, content=b"x" * 20))
    )
    small = SupabaseObjectStore(
        "https://objects.example.test", "vigia-private", "key", client=client, max_bytes=10
    )
    with pytest.raises(ObjectIntegrityError):
        small.put(b"x" * 11)
    with pytest.raises(ObjectIntegrityError):
        small.get("supabase-objects://vigia-private/sha256/" + "a" * 64)


def test_new_secret_key_is_not_sent_as_bearer():
    def check(request):
        assert request.headers["apikey"] == "sb_secret_test-only"
        assert "authorization" not in request.headers
        return httpx.Response(404)

    store = SupabaseObjectStore(
        "https://objects.example.test",
        "vigia-private",
        "sb_secret_test-only",
        client=httpx.Client(transport=httpx.MockTransport(check)),
    )
    with pytest.raises(StorageUnavailable):
        store.get("supabase-objects://vigia-private/sha256/" + "a" * 64)


def test_pipeline_missing_is_not_a_fresh_prevention_status(tmp_path):
    with TestClient(create_app(Settings(database=tmp_path / "state.sqlite3"))) as client:
        assert client.get("/health").status_code == 200
        status = client.get("/api/v1/pipeline/status").json()
        assert status["state"] == "missing" and status["fresh"] is False
        assert status["objects_checked"] is False
        ready = client.get("/ready")
        assert ready.status_code == 503 and ready.json()["ready_for"] == "reports_only"


def test_api_bundle_reproducible_and_relocatable_without_geo_or_git(tmp_path):
    first, second = tmp_path / "api-1.zip", tmp_path / "api-2.zip"
    built = build_bundle("api", first)
    assert build_bundle("api", second)["sha256"] == built["sha256"]
    runtime = tmp_path / "unrelated-api-directory"
    restore_bundle(first, runtime, built["sha256"])
    requirements = (runtime / "requirements.txt").read_text(encoding="utf-8")
    assert "psycopg==" in requirements
    assert "rasterio==" not in requirements and "numpy==" not in requirements
    assert not list(runtime.rglob("*.tif")) and not (runtime / ".git").exists()
    assert not list(runtime.rglob(".env*"))
    code = """import sys
from fastapi.testclient import TestClient
from vigia_api.main import create_app
from vigia_api.config import Settings,REPO_ROOT
with TestClient(create_app(Settings(database=REPO_ROOT/'test.sqlite3'))) as client:
 assert client.get('/api/v1/report-zones').status_code == 200
 assert client.get('/contracts/risk-cells.schema.json').status_code == 200
 assert client.get('/admin').status_code == 200
 assert client.get('/api/v1/terrain/damas-alluriquin/basin').status_code == 200
assert 'numpy' not in sys.modules and 'rasterio' not in sys.modules
print('isolated-api-ok')"""
    result = subprocess.run(
        [sys.executable, "-c", code],
        cwd=runtime,
        env={**os.environ, "VIGIA_DATA_ROOT": str(runtime), "PYTHONPATH": str(runtime / "src")},
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr
    assert "isolated-api-ok" in result.stdout


def test_restore_rejects_tampering_paths_and_overwrite_before_writing(tmp_path):
    archive = tmp_path / "bad.zip"
    with zipfile.ZipFile(archive, "w") as out:
        out.writestr("../outside", b"no")
    target = tmp_path / "destination"
    with pytest.raises(ValueError):
        restore_bundle(archive, target, hashlib.sha256(archive.read_bytes()).hexdigest())
    assert not target.exists() and not (tmp_path / "outside").exists()
    with pytest.raises(ValueError):
        restore_bundle(archive, target, "0" * 64)


@pytest.mark.parametrize("attack", ["changed_file", "extra_file", "duplicate_file", "alias_path"])
def test_bundle_inventory_and_internal_hashes_are_checked(tmp_path, attack):
    valid = tmp_path / "valid.zip"
    build_bundle("api", valid)
    with zipfile.ZipFile(valid) as z:
        files = {name: z.read(name) for name in z.namelist()}
    if attack == "changed_file":
        files["app.py"] += b"\n# unexpected change"
    elif attack == "extra_file":
        files["unexpected.txt"] = b"no"
    elif attack == "alias_path":
        files["src//duplicate.py"] = b"no"
    tampered = tmp_path / "tampered.zip"
    with zipfile.ZipFile(tampered, "w") as z:
        for name, raw in files.items():
            z.writestr(name, raw)
        if attack == "duplicate_file":
            z.writestr("app.py", b"duplicate")
    target = tmp_path / "new-runtime"
    with pytest.raises(ValueError):
        restore_bundle(tampered, target, hashlib.sha256(tampered.read_bytes()).hexdigest())
    assert not target.exists()
