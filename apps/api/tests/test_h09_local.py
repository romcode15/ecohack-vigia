import copy
import csv
import hashlib
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from threading import Barrier, Event
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from test_storage_parity import empty_postgres, postgres_schema  # noqa: F401

from vigia_api.config import REPO_ROOT, Settings
from vigia_api.dataset_export import export_dataset
from vigia_api.main import create_app
from vigia_api.objects import LocalObjectStore
from vigia_api.postgres_store import PostgresStore
from vigia_api.publication import latest_publication, publish_bundle, read_layer, refresh_shared
from vigia_api.sqlite_import import import_sqlite
from vigia_api.storage_errors import StorageUnavailable
from vigia_api.store import SnapshotConflict, SQLiteStore
from vigia_api.timeutil import instant, load_json


@pytest.fixture
def pgstore(request, tmp_path):
    pg_url = request.getfixturevalue("postgres_schema")
    empty_postgres(pg_url)
    instance = PostgresStore(pg_url, LocalObjectStore(tmp_path / "objects"))
    instance.initialize()
    return instance


@pytest.fixture
def saved_bundle(reference_inputs):
    return (
        REPO_ROOT / "data/evidence/preventive" / reference_inputs["basin_run"],
        REPO_ROOT / reference_inputs["basin_capture"] / "inputs.json",
    )


@pytest.mark.parametrize("same_content", [True, False])
def test_concurrent_snapshot_identity(pgstore, risk_document, same_content, monkeypatch):
    barrier = Barrier(2)
    connect = pgstore._connect

    class Result:
        def __init__(self, row):
            self.row = row

        def fetchone(self):
            return self.row

    class Proxy:
        def __init__(self, db):
            self.db = db

        def execute(self, query, params=None):
            result = self.db.execute(query, params)
            if "SELECT payload_sha256" in query and "FOR UPDATE" in query:
                row = result.fetchone()
                barrier.wait(timeout=10)
                return Result(row)
            return result

    @contextmanager
    def concurrent_connection():
        with connect() as db:
            yield Proxy(db)

    monkeypatch.setattr(pgstore, "_connect", concurrent_connection)
    changed = copy.deepcopy(risk_document)
    if not same_content:
        changed["metadata"]["notice"] += " Otro contenido"

    def save(document):
        try:
            return pgstore.import_risk(document)
        except SnapshotConflict:
            return "conflict"

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(save, [risk_document, changed]))
    assert results.count("conflict") == (0 if same_content else 1)


def test_import_dry_run_preserves_source_modes_ids_and_hashes(
    pgstore, tmp_path, risk_document, current_raw
):
    from test_storage_parity import capture, report

    path = tmp_path / "source.sqlite3"
    source = SQLiteStore(path)
    source.initialize()
    demo = report(source, "demonstration", 1)
    real = report(source, "real", 2)
    with source.connection() as db:
        db.execute(
            "UPDATE citizen_reports SET data_mode='legacy_unclassified' WHERE report_id=?",
            (demo["report_id"],),
        )
        db.execute("DROP INDEX report_submission_key")
        db.execute("ALTER TABLE citizen_reports DROP COLUMN submission_key")
        db.execute("PRAGMA user_version = 3")
    source.import_risk(risk_document)
    metadata = capture(current_raw)
    source.save_weather(metadata, current_raw)
    before = hashlib.sha256(path.read_bytes()).hexdigest()
    plan = import_sqlite(pgstore, path, ["real", "legacy_unclassified"])
    assert plan["counts"] == {"reports": 2, "risk_snapshots": 1, "weather_captures": 1}
    assert pgstore.counts()["citizen_reports"] == 0
    for _ in range(2):
        import_sqlite(pgstore, path, ["real", "legacy_unclassified"], apply=True)
    assert pgstore.counts()["citizen_reports"] == 2
    assert pgstore.reports("real", limit=10)[0][0]["report_id"] == real["report_id"]
    assert pgstore.reports("legacy_unclassified", limit=10)[0][0]["report_id"] == demo["report_id"]
    assert pgstore.weather_capture(metadata["capture_id"])[1] == current_raw
    assert hashlib.sha256(path.read_bytes()).hexdigest() == before


def test_publish_complete_read_from_objects_and_export_without_demo(
    pgstore, saved_bundle, tmp_path
):
    from test_storage_parity import report

    folder, source = saved_bundle
    result = publish_bundle(pgstore, folder, source, version="test")
    moment = instant(result["reference"])
    assert latest_publication(pgstore, moment)["run"] == result["run"]
    assert latest_publication(pgstore, moment.replace(hour=moment.hour + 1)) is None
    for hazard in ("flood", "landslide"):
        for horizon in (6, 24):
            assert (
                read_layer(pgstore, result["run"], hazard, horizon)
                == (folder / f"{hazard}-{horizon}h.geojson").read_bytes()
            )
    report(pgstore, "real", 1)
    report(pgstore, "demonstration", 2)
    exports = []
    for index in range(2):
        path = tmp_path / f"export-{index}"
        output = export_dataset(
            pgstore, path, start="2026-12-09T00:00:00Z", until="2026-12-10T00:00:00Z"
        )
        assert output["row_counts"]["risk-cells.csv"] == 312
        with (path / "citizen-declarations.csv").open(encoding="utf8") as file:
            declarations = list(csv.DictReader(file))
        assert len(declarations) == 1 and declarations[0]["data_mode"] == "real"
        assert "description" not in declarations[0]
        for name, digest in load_json((path / "manifest.json").read_bytes())["files"].items():
            assert hashlib.sha256((path / name).read_bytes()).hexdigest() == digest
        exports.append(output["version"])
    assert exports[0] == exports[1]


def test_bad_bundle_does_not_publish_partial_cycle(pgstore, saved_bundle, tmp_path):
    import shutil

    folder, source = saved_bundle
    target = tmp_path / "broken"
    shutil.copytree(folder, target)
    (target / "landslide-6h.trace.json").write_bytes(b"{}")
    with pytest.raises(ValueError):
        publish_bundle(pgstore, target, source, version="test")
    with pgstore._connect() as db:
        assert db.execute("SELECT count(*) AS n FROM vigia.latest_publication").fetchone()["n"] == 0


def test_pg_api_reads_objects_and_rejects_missing_object(
    pgstore, saved_bundle, tmp_path, monkeypatch
):
    import vigia_api.main as main_module

    folder, source = saved_bundle
    result = publish_bundle(pgstore, folder, source, version="test")
    assert pgstore.counts()["weather_captures"] > 0
    config = Settings(database_url=pgstore._url, objects_path=pgstore.objects.root)
    app = create_app(config, clock=lambda: instant(result["reference"]))
    monkeypatch.setattr(main_module, "REPO_ROOT", tmp_path / "no-replay-files")
    with TestClient(app) as client:
        assert client.get("/api/v1/pilot/latest-replay").json()["run"] == result["run"]
        for hazard in ("flood", "landslide"):
            for horizon in (6, 24):
                response = client.get(
                    f"/api/v1/replays/{result['run']}/risk-cells?hazard={hazard}&horizon_hours={horizon}"
                )
                assert response.status_code == 200
                assert response.content == (folder / f"{hazard}-{horizon}h.geojson").read_bytes()
        raw = (folder / "flood-6h.geojson").read_bytes()
        pgstore.objects._path(hashlib.sha256(raw).hexdigest()).unlink()
        assert (
            client.get(
                f"/api/v1/replays/{result['run']}/risk-cells?hazard=flood&horizon_hours=6"
            ).status_code
            == 503
        )


def test_shared_cycle_failure_recovery_expiry_and_overlap(pgstore, saved_bundle):
    folder, source = saved_bundle
    reference = load_json(source.read_bytes())["reference_time"]
    now = instant(reference)

    def outage():
        raise OSError("message-that-must-not-be-persisted")

    with pytest.raises(OSError):
        refresh_shared(pgstore, clock=lambda: now, builder=outage)
    with pgstore._connect() as db:
        assert (
            db.execute("SELECT reason FROM vigia.pipeline_failures").fetchone()["reason"]
            == "OSError"
        )
    entered, release = Event(), Event()

    def builder():
        entered.set()
        assert release.wait(15)
        return reference, folder.name, str(source)

    with ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(refresh_shared, pgstore, clock=lambda: now, builder=builder)
        assert entered.wait(10)
        assert refresh_shared(pgstore, clock=lambda: now, builder=outage)["status"] == "in_progress"
        release.set()
        assert first.result()["status"] == "published"
    assert (
        refresh_shared(pgstore, clock=lambda: now, builder=outage)["status"] == "already_published"
    )


def test_api_storage_failure_returns_503_not_receipt(tmp_path, monkeypatch):
    app = create_app(Settings(database=tmp_path / "failure.sqlite3"))

    def unavailable(*args, **kwargs):
        raise StorageUnavailable("private details")

    with TestClient(app) as client:
        monkeypatch.setattr(app.state.store, "add_report", unavailable)
        from test_storage_parity import ZONES

        response = client.post(
            "/api/v1/reports",
            json={
                "hazard": "road",
                "description": "Test",
                "cell_id": ZONES[0],
                "data_mode": "demonstration",
                "reported_at": "2026-12-09T00:00:00Z",
                "submission_key": str(uuid4()),
            },
        )
        assert response.status_code == 503
        assert "private details" not in response.text and "report_id" not in response.text


def test_delayed_cycle_does_not_publish_or_extend_dates(pgstore, saved_bundle):
    from datetime import timedelta

    folder, source = saved_bundle
    reference = instant(load_json(source.read_bytes())["reference_time"])
    now = reference

    def delayed():
        nonlocal now
        now += timedelta(hours=1)
        return reference.isoformat(), folder.name, str(source)

    with pytest.raises(ValueError, match="venció"):
        refresh_shared(pgstore, clock=lambda: now, builder=delayed)
    assert latest_publication(pgstore, reference) is None
    with pgstore._connect() as db:
        assert (
            db.execute("SELECT status FROM vigia.pipeline_cycles").fetchone()["status"] == "failed"
        )


def test_failed_object_storage_never_publishes(pgstore, saved_bundle, monkeypatch):
    folder, source = saved_bundle

    def unavailable(raw):
        raise OSError("controlled object storage failure")

    monkeypatch.setattr(pgstore.objects, "put", unavailable)
    with pytest.raises(OSError):
        publish_bundle(pgstore, folder, source, version="test")
    with pgstore._connect() as db:
        assert db.execute("SELECT count(*) AS n FROM vigia.latest_publication").fetchone()["n"] == 0
        assert db.execute("SELECT count(*) AS n FROM vigia.run_outputs").fetchone()["n"] == 0
