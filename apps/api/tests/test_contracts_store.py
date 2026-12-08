from copy import deepcopy

import pytest

from vigia_api.config import REPO_ROOT
from vigia_api.contracts import ContractError, validate_risk_cells
from vigia_api.store import SnapshotConflict, Store
from vigia_api.timeutil import instant, load_json


@pytest.mark.parametrize("name", ["flood-6h", "flood-24h", "landslide-6h", "landslide-24h"])
def test_shared_canonical_fixtures(name):
    document = load_json((REPO_ROOT / f"fixtures/risk-cells/{name}.demo.geojson").read_bytes())
    assert validate_risk_cells(document) is document


@pytest.mark.parametrize(
    "change",
    [
        lambda d: d["features"][3]["properties"].update(index=0),
        lambda d: d["features"][5]["properties"]["quality"].update(valid_area_fraction=1),
        lambda d: d["features"][0]["properties"].update(source_ids=["invented"]),
        lambda d: d["features"][0].update(geometry=deepcopy(d["features"][1]["geometry"])),
        lambda d: d["features"][0]["properties"].update(subscription_cell=d["features"][0]["id"]),
        lambda d: d["metadata"].update(execution_mode="operational"),
        lambda d: d["features"][0]["properties"]["hydrology"].update(upstream_data_complete=False),
        lambda d: d["features"][0]["properties"].update(calculated_at="2026-12-07T12:00:00Z"),
    ],
)
def test_contract_rejects_material_inconsistencies(risk_document, change):
    change(risk_document)
    with pytest.raises(ContractError):
        validate_risk_cells(risk_document)


def test_reference_and_execution_clocks_are_separate(risk_document):
    risk_document["metadata"]["generated_at"] = "2026-12-07T12:00:00Z"
    for cell in risk_document["features"]:
        if cell["properties"]["level"] != "unknown":
            cell["properties"]["calculated_at"] = "2026-12-07T12:00:00Z"
    validate_risk_cells(risk_document)
    with pytest.raises(ContractError, match="vigente"):
        validate_risk_cells(risk_document, as_of=instant("2026-12-07T12:00:00Z"))


def test_store_survives_restart_and_keeps_snapshot_immutable(store, risk_document):
    run_id = store.import_risk(risk_document)
    assert store.import_risk(risk_document) == run_id
    restarted = Store(store.path)
    restarted.initialize()
    found = restarted.latest_risk("demo", "flood", 24, "2026-12-07T12:00:00.000Z")
    assert found == risk_document
    assert restarted.latest_risk("operational", "flood", 24, "2026-12-07T12:00:00.000Z") is None
    risk_document["features"][0]["properties"]["index"] += 1
    with pytest.raises(SnapshotConflict):
        restarted.import_risk(risk_document)
    assert restarted.counts()["risk_snapshots"] == 1


def test_database_rejects_a_future_schema_version(store):
    with store.connection() as connection:
        connection.execute("PRAGMA user_version=99")
    with pytest.raises(ValueError, match="posterior"):
        store.initialize()
