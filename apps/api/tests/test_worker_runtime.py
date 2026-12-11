import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Event

import pytest
from fastapi.testclient import TestClient
from test_h09_local import pgstore as pgstore
from test_h09_local import saved_bundle as saved_bundle
from test_storage_parity import postgres_schema as postgres_schema

from vigia_api.config import REPO_ROOT, Settings
from vigia_api.main import create_app
from vigia_api.publication import latest_publication, refresh_shared
from vigia_api.runtime_bundle import build_bundle, restore_bundle
from vigia_api.timeutil import instant, load_json


def test_expired_owner_cannot_publish_over_new_owner(pgstore, saved_bundle):
    folder, source = saved_bundle
    reference = load_json(source.read_bytes())["reference_time"]
    entered, release = Event(), Event()

    def old_builder():
        entered.set()
        assert release.wait(30)
        return reference, folder.name, str(source)

    with ThreadPoolExecutor(max_workers=2) as pool:
        old = pool.submit(
            refresh_shared, pgstore, clock=lambda: instant(reference), builder=old_builder
        )
        assert entered.wait(10)
        with pgstore._connect() as db:
            db.execute(
                "UPDATE vigia.pipeline_cycles SET lease_until=clock_timestamp()-interval '1 second'"
            )
        result = refresh_shared(
            pgstore,
            clock=lambda: instant(reference),
            builder=lambda: (reference, folder.name, str(source)),
        )
        release.set()
        assert result["status"] == "published"
        with pytest.raises(ValueError, match="reclamación"):
            old.result()
    with pgstore._connect() as db:
        row = db.execute("SELECT status,attempts FROM vigia.pipeline_cycles").fetchone()
        assert row == {"status": "published", "attempts": 2}
        assert db.execute("SELECT count(*) AS n FROM vigia.pipeline_failures").fetchone()["n"] == 0


def test_expired_unreplaced_claim_fails_without_publication(pgstore, saved_bundle):
    folder, source = saved_bundle
    reference = load_json(source.read_bytes())["reference_time"]

    def delayed():
        with pgstore._connect() as db:
            db.execute(
                "UPDATE vigia.pipeline_cycles SET lease_until=clock_timestamp()-interval '1 second'"
            )
        return reference, folder.name, str(source)

    with pytest.raises(ValueError, match="reclamación"):
        refresh_shared(pgstore, clock=lambda: instant(reference), builder=delayed)
    assert latest_publication(pgstore, instant(reference)) is None


def test_diagnosis_separates_alive_api_from_expired_cycle_and_redacts_failure(
    pgstore, saved_bundle
):
    folder, source = saved_bundle
    reference = load_json(source.read_bytes())["reference_time"]
    now = [instant(reference)]
    refresh_shared(
        pgstore, clock=lambda: now[0], builder=lambda: (reference, folder.name, str(source))
    )
    with pgstore._connect() as db:
        db.execute(
            "INSERT INTO vigia.pipeline_failures(cycle_key,stage,reason) VALUES"
            "('damas_pilot:test','test','password=private-value')"
        )
    app = create_app(
        Settings(database_url=pgstore._url, objects_path=pgstore.objects.root), clock=lambda: now[0]
    )
    with TestClient(app) as client:
        # A fresh replay is not operational readiness.
        assert client.get("/ready").status_code == 503
        body = client.get("/api/v1/pipeline/status").json()
        assert body["last_failure"]["category"] == "WorkerFailure"
        assert "private-value" not in str(body)
        now[0] += timedelta(hours=1)
        assert client.get("/health").status_code == 200
        assert client.get("/ready").status_code == 503
        assert client.get("/api/v1/pipeline/status").json()["state"] == "expired"


def test_worker_restored_in_empty_tree_can_rebuild_pinned_inputs_without_git(
    tmp_path, reference_inputs
):
    archive = tmp_path / "worker.zip"
    bundle = build_bundle("worker", archive)
    runtime = tmp_path / "worker-independent-directory"
    restore_bundle(archive, runtime, bundle["sha256"])
    assert len(list(runtime.rglob("*.tif"))) == 6
    captured = REPO_ROOT / reference_inputs["basin_capture"]
    replay = runtime / "data/evidence/basin-weather" / captured.name
    replay.mkdir(parents=True)
    for file in captured.iterdir():
        if file.name in {"inputs.json", "capture.json"} or file.name.startswith("batch-"):
            shutil.copyfile(file, replay / file.name)
    code = """import sys
from pathlib import Path
from vigia_api.config import REPO_ROOT
from vigia_api.preventive import build_indices
from vigia_api.publication import code_version
result=build_indices(Path(sys.argv[1]))
assert code_version().startswith('a'*40+'+source-')
print(result['run'])"""
    result = subprocess.run(
        [sys.executable, "-c", code, str(replay)],
        cwd=runtime,
        env={
            **os.environ,
            "PYTHONPATH": str(runtime / "src"),
            "VIGIA_DATA_ROOT": str(runtime),
            "VIGIA_CODE_REVISION": "a" * 40,
        },
        capture_output=True,
        text=True,
        timeout=180,
    )
    assert result.returncode == 0, result.stderr
    run = result.stdout.strip().splitlines()[-1]
    expected = REPO_ROOT / "data/evidence/preventive" / reference_inputs["basin_run"]
    for hazard in ["flood", "landslide"]:
        for hours in [6, 24]:
            name = f"{hazard}-{hours}h.geojson"
            previous = load_json((expected / name).read_bytes())
            actual = load_json((runtime / "data/evidence/preventive" / run / name).read_bytes())
            assert [
                (f["id"], f["properties"]["index"], f["properties"]["quality"])
                for f in actual["features"]
            ] == [
                (f["id"], f["properties"]["index"], f["properties"]["quality"])
                for f in previous["features"]
            ]
    assert (runtime / "data/pilot/index-design.v0.1.json").read_bytes() == (
        REPO_ROOT / "data/pilot/index-design.v0.1.json"
    ).read_bytes()
