"""F1: controlled clocks/captures, never evidence of a real forecast or incident."""

import copy
import hashlib
import shutil
from datetime import timedelta

import pytest

pytest.importorskip("pyflwdir", exc_type=ModuleNotFoundError)

from fastapi.testclient import TestClient
from test_h09_local import pgstore as pgstore
from test_h09_local import saved_bundle as saved_bundle
from test_storage_parity import postgres_schema as postgres_schema

from vigia_api import preventive
from vigia_api.config import Settings
from vigia_api.contracts import ContractError, validate_risk_cells
from vigia_api.main import create_app
from vigia_api.operational import live_context
from vigia_api.publication import latest_publication, publish_bundle, read_bundle, refresh_shared
from vigia_api.terrain_build import save_json
from vigia_api.timeutil import instant, iso, load_json


@pytest.fixture
def live_bundle(tmp_path, monkeypatch, saved_bundle):
    _, original = saved_bundle
    folder = tmp_path / "controlled-capture"
    shutil.copytree(original.parent, folder)
    capture = load_json((folder / "capture.json").read_bytes())
    ref = instant(capture["reference_time"])
    capture.update(
        product="open-meteo-forecast-api", capture_started_at=iso(ref + timedelta(minutes=1))
    )
    for batch in capture["batches"]:
        batch["retrieved_at"] = iso(ref + timedelta(minutes=2))
    save_json(folder / "capture.json", capture)
    inputs = load_json((folder / "inputs.json").read_bytes())
    inputs["source_capture_sha256"] = hashlib.sha256(
        (folder / "capture.json").read_bytes()
    ).hexdigest()
    save_json(folder / "inputs.json", inputs)
    now = ref + timedelta(minutes=3)
    monkeypatch.setattr(preventive, "utc_now", lambda: now)
    monkeypatch.setattr(preventive, "REPLAYS", tmp_path / "outputs")
    rules = load_json(preventive.OPERATIONAL_DESIGN.read_bytes())
    result = preventive.render_indices(folder, rules, execution_mode="operational")
    return preventive.REPLAYS / result["run"], folder / "inputs.json", now


def test_temporal_provenance_and_replay_are_not_interchangeable(live_bundle, saved_bundle):
    folder, source, now = live_bundle
    bundle = read_bundle(folder, source)
    assert bundle["execution_mode"] == "operational"
    for document in bundle["documents"].values():
        meta = document["metadata"]
        assert meta["sources"][1]["issued_at"] is None
        assert meta["operational_context"]["antecedent_kind"] == "model_estimate"
        validate_risk_cells(document, as_of=now)
        with pytest.raises(ContractError, match="vigente"):
            validate_risk_cells(document, as_of=instant(meta["operational_context"]["valid_until"]))
        changed = copy.deepcopy(document)
        changed["metadata"]["sources"][1]["issued_at"] = iso(now)
        with pytest.raises(ContractError):
            validate_risk_cells(changed)
    historical = load_json(saved_bundle[1].with_name("capture.json").read_bytes())
    with pytest.raises(ValueError):
        live_context(historical, now)
    assert read_bundle(*saved_bundle)["execution_mode"] == "historical_replay"


def test_current_publication_four_layers_expiry_and_preserved_history(
    pgstore, live_bundle, saved_bundle
):
    folder, source, now = live_bundle
    original_bytes = saved_bundle[0].joinpath("flood-24h.geojson").read_bytes()
    old = publish_bundle(pgstore, *saved_bundle)
    result = publish_bundle(
        pgstore, folder, source, execution_mode="operational", clock=lambda: now
    )
    assert result["execution_mode"] == "operational"
    # A later manual replay import cannot replace the operational pointer.
    publish_bundle(pgstore, *saved_bundle)
    assert latest_publication(pgstore, now)["run"] == result["run"]
    assert saved_bundle[0].joinpath("flood-24h.geojson").read_bytes() == original_bytes
    moment = [now]
    settings = Settings(database_url=pgstore._url, objects_path=pgstore.objects.root)
    with TestClient(create_app(settings, clock=lambda: moment[0])) as client:
        descriptor = client.get("/api/v1/risk/current").json()
        assert len(descriptor["layers"]) == 4
        assert client.get("/health").json()["risk_engine_implemented"] is True
        assert client.get("/ready").status_code == 200
        for layer in descriptor["layers"]:
            query = {"hazard": layer["hazard"], "horizon_hours": layer["horizon_hours"]}
            response = client.get(descriptor["risk_cells_path"], params=query)
            assert response.status_code == 200
            assert hashlib.sha256(response.content).hexdigest() == layer["sha256"]
            assert response.headers["x-vigia-execution-mode"] == "operational"
            assert client.get("/api/v1/risk-cells", params=query).content == response.content
        assert (
            client.get(f"/api/v1/replays/{old['run']}/risk-cells", params=query).status_code == 200
        )
        assert (
            client.get(f"/api/v1/replays/{result['run']}/risk-cells", params=query).status_code
            == 404
        )
        assert client.get("/api/v1/pilot/latest-replay").status_code == 503
        # Corruption is never served, even while the publication's dates are still valid.
        raw = folder.joinpath("flood-24h.geojson").read_bytes()
        obj = pgstore.objects._path(hashlib.sha256(raw).hexdigest())
        obj.write_bytes(b"corrupted")
        assert (
            client.get(
                descriptor["risk_cells_path"], params={"hazard": "flood", "horizon_hours": 24}
            ).status_code
            == 503
        )
        obj.write_bytes(raw)
        moment[0] = instant(descriptor["valid_until"])
        assert client.get("/api/v1/risk/current").status_code == 503
        assert client.get(descriptor["risk_cells_path"], params=query).status_code == 503
        assert client.get("/api/v1/risk-cells", params=query).status_code == 503
        assert client.get("/api/v1/pipeline/status").json()["state"] == "expired"
        assert client.get("/ready").status_code == 503


def test_stale_and_mixed_bundles_never_replace_last_publication(pgstore, live_bundle, saved_bundle):
    folder, source, now = live_bundle
    previous = publish_bundle(pgstore, *saved_bundle)
    with pytest.raises(ContractError):
        publish_bundle(pgstore, folder, source, clock=lambda: now + timedelta(hours=1))
    assert latest_publication(pgstore, instant(previous["reference"]))["run"] == previous["run"]
    manifest_path = folder / "manifest.json"
    manifest = load_json(manifest_path.read_bytes())
    name = "flood-6h.geojson"
    historical = saved_bundle[0].joinpath(name).read_bytes()
    folder.joinpath(name).write_bytes(historical)
    manifest["files"][name] = hashlib.sha256(historical).hexdigest()
    save_json(manifest_path, manifest)
    with pytest.raises(ValueError):
        publish_bundle(pgstore, folder, source, clock=lambda: now)
    assert latest_publication(pgstore, instant(previous["reference"]))["run"] == previous["run"]


def test_operational_cycle_is_idempotent_and_checks_mode(pgstore, live_bundle, monkeypatch):
    folder, source, now = live_bundle
    import vigia_api.publication as publication

    monkeypatch.setattr(publication, "REPO_ROOT", folder.parent.parent / "runtime")
    # refresh_shared locates the generated bundle by its immutable run id.
    target = publication.REPO_ROOT / "data/evidence/preventive" / folder.name
    shutil.copytree(folder, target)
    # read_bundle still resolves the terrain via REPO_ROOT; keep only the known manifest.
    bundle = load_json(source.read_bytes())
    from vigia_api.config import REPO_ROOT

    terrain = f"data/evidence/hydrology/{bundle['terrain_run']}/manifest.json"
    dest = publication.REPO_ROOT / terrain
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(REPO_ROOT / terrain, dest)
    count = []

    def builder():
        count.append(1)
        return bundle["reference_time"], folder.name, str(source)

    assert (
        refresh_shared(pgstore, clock=lambda: now, builder=builder, execution_mode="operational")[
            "status"
        ]
        == "published"
    )
    assert (
        refresh_shared(pgstore, clock=lambda: now, builder=builder, execution_mode="operational")[
            "status"
        ]
        == "already_published"
    )
    assert len(count) == 1


def test_publication_survives_crash_before_alert_evaluation(pgstore, live_bundle):
    from vigia_api.alert_engine import reconcile

    folder, source, now = live_bundle
    result = publish_bundle(pgstore, folder, source, clock=lambda: now)
    # Simulate process loss after commit: do not call the engine until another invocation.
    with pgstore._connect() as db:
        row = db.execute(
            "SELECT status FROM vigia.alert_jobs WHERE run_id=%s", (result["run"],)
        ).fetchone()
        assert row["status"] == "pending"
    restored = reconcile(pgstore, clock=lambda: now)
    assert restored["evaluations"][0]["status"] == "evaluated"
    assert reconcile(pgstore, clock=lambda: now)["evaluations"] == []
    with pgstore._connect() as db:
        assert db.execute("SELECT count(*) AS n FROM vigia.alert_states").fetchone()["n"] == 78 * 4
        assert (
            db.execute("SELECT count(*) AS n FROM vigia.notification_outbox").fetchone()["n"] == 0
        )
