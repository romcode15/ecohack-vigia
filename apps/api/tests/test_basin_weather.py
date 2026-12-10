import pytest

pytest.importorskip("pyflwdir", exc_type=ModuleNotFoundError)

from vigia_api.basin_weather import WINDOWS, read_grids, reconstruction_difference, weighted
from vigia_api.config import REPO_ROOT
from vigia_api.timeutil import load_json


def test_replay_tolerates_only_inverse_projection_roundoff():
    latitude = -0.39272489743222383
    expected = {"reaches": [{"section_wgs84": [-79.0, latitude], "area_km2": 1.0}]}
    actual = {"reaches": [{"section_wgs84": [-79.0, -0.3927248974322237], "area_km2": 1.0}]}
    assert reconstruction_difference(actual, expected) is None
    actual["reaches"][0]["section_wgs84"][1] += 1e-10
    assert "section_wgs84" in reconstruction_difference(actual, expected)
    actual["reaches"][0]["section_wgs84"][1] = latitude
    actual["reaches"][0]["area_km2"] += 1e-15
    assert "area_km2" in reconstruction_difference(actual, expected)
    assert reconstruction_difference({"rain": 1.0}, {"rain": 1})
    assert reconstruction_difference({"rain": 1.0}, {"rain": 1.0 + 1e-15})
    assert reconstruction_difference({"grids": []}, {"grids": {}})
    assert reconstruction_difference({"missing": None}, {})


def test_window_with_gap_keeps_its_missing_area():
    grids = {
        key: {"windows": {name: {"total_mm": depth} for name in WINDOWS}}
        for key, depth in [("a", 0), ("b", 12)]
    }
    grids["b"]["windows"]["forecast_6h"]["total_mm"] = None
    result = weighted({"x": 2, "y": 1, "z": 1}, {"x": "a", "y": "a", "z": "b"}, grids, 0.0009)
    assert result["grid_weights"] == {"a": 0.75, "b": 0.25}
    assert result["windows"]["forecast_6h"] == {"total_mm": None, "coverage_fraction": 0.75}
    assert result["windows"]["forecast_24h"] == {"total_mm": 3, "coverage_fraction": 1}


def test_pilot_capture_rebuilds_local_inputs_and_closes_area_balance(reference_inputs):
    folder = REPO_ROOT / reference_inputs["basin_capture"]
    data = load_json((folder / "inputs.json").read_bytes())
    record = load_json((folder / "capture.json").read_bytes())
    zones, grids = read_grids(folder, record)
    assert grids == data["grids"]
    assert {k: v["grid"] for k, v in data["local_zones"].items()} == zones
    assert len(zones) == 78 and len(grids) == 4
    areas = [v["pilot_area_km2"] for v in data["local_zones"].values()]
    assert sum(areas) == pytest.approx(data["basin"]["area_km2"])
    assert len(data["reaches"]) == 29
    for row in [data["basin"], *data["reaches"]]:
        assert sum(row["grid_area_km2"].values()) == pytest.approx(row["area_km2"])
        assert sum(row["grid_weights"].values()) == pytest.approx(1)
