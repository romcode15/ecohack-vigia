import pytest

pytest.importorskip("pyflwdir", exc_type=ModuleNotFoundError)

import numpy as np
from fastapi.testclient import TestClient

from vigia_api import preventive
from vigia_api.config import Settings
from vigia_api.contracts import ContractError, validate_risk_cells
from vigia_api.main import create_app
from vigia_api.timeutil import load_json

RUN = "20261208T040127784726Z"


def test_laplacian_plane_bowl_and_missing_neighbour():
    y, x = np.mgrid[-2:3, -2:3]
    assert preventive.laplacian(3 * x + 2 * y, 1, 1)[2, 2] == 0
    bowl = (x * x + y * y).astype(float)
    assert preventive.laplacian(bowl, 1, 1)[2, 2] == 4
    bowl[2, 1] = np.nan
    assert np.isnan(preventive.laplacian(bowl, 1, 1)[2, 2])


def test_missing_rain_is_gray_and_partial_never_counts_missing_pixels():
    rules = load_json(preventive.DESIGN.read_bytes())
    rain = {k: {"total_mm": 0} for k in ["antecedent_24h", "antecedent_72h", "forecast_6h"]}
    bad = {**rain, "forecast_6h": {"total_mm": None}}
    unit = ("r", np.ones(3), rain)
    broken = ("s", np.ones(2), bad)
    value, level, q, _ = preventive.estimate([unit, broken], 10, 6, rules, "flood")
    assert (value, level, q["valid_area_fraction"]) == (0, "low", 0.3)
    value, level, q, _ = preventive.estimate([broken], 10, 6, rules, "flood")
    assert (value, level, q["reason_codes"]) == (None, "unknown", ["missing_rainfall"])


def test_offline_rebuild_reproduces_all_scores_masks_and_factors(
    tmp_path, monkeypatch, reference_inputs
):
    reference = preventive.REPLAYS / reference_inputs["basin_run"]
    monkeypatch.setattr(preventive, "REPLAYS", tmp_path)
    repeat = tmp_path / preventive.build_indices()["run"]
    manifest = load_json((repeat / "manifest.json").read_bytes())
    assert manifest["design_sha256"] == preventive.digest(repeat / "design.json")
    traces = list(reference.glob("*.trace.json"))
    layers = list(reference.glob("*.geojson"))
    assert len(traces) == len(layers) == 4
    for trace in traces:
        assert load_json(trace.read_bytes()) == load_json((repeat / trace.name).read_bytes())
    for geo in layers:
        new = load_json((repeat / geo.name).read_bytes())
        old = load_json(geo.read_bytes())
        for a, b in zip(new["features"], old["features"], strict=True):
            a["properties"].pop("calculated_at")
            b["properties"].pop("calculated_at")
            assert a == b


def test_dated_api_and_no_operational_promotion(tmp_path):
    with TestClient(create_app(Settings(database=tmp_path / "db"))) as client:
        for hazard in ("landslide", "flood"):
            for horizon in (6, 24):
                q = f"?hazard={hazard}&horizon_hours={horizon}"
                r = client.get(f"/api/v1/replays/{RUN}/risk-cells" + q)
                assert r.status_code == 200 and len(r.json()["features"]) == 78
                assert client.get("/api/v1/risk-cells" + q).status_code == 503
                doc = r.json()
                doc["metadata"]["execution_mode"] = "operational"
                with pytest.raises(ContractError):
                    validate_risk_cells(doc)
