import httpx
import pytest

from vigia_api.cli import main
from vigia_api.drainage import confluence_candidates, inspect_drainage
from vigia_api.terrain import tiles_for_bounds
from vigia_api.timeutil import load_json


def test_exploration_envelope_crosses_a_tile_edge():
    tiles = tiles_for_bounds([-79.02, -0.46, -78.9, -0.29])
    assert tiles == [
        "Copernicus_DSM_COG_10_S01_00_W080_00_DEM",
        "Copernicus_DSM_COG_10_S01_00_W079_00_DEM",
    ]


def test_osm_candidates_require_a_shared_node_not_similar_names():
    body = {
        "elements": [
            {
                "type": "way",
                "id": 1,
                "tags": {"name": "Río Damas"},
                "nodes": [10, 11],
                "geometry": [{"lat": -0.4, "lon": -79.0}, {"lat": -0.3, "lon": -79.01}],
            },
            {"type": "way", "id": 2, "tags": {"name": "Río Toachi"}, "nodes": [11, 12]},
            {"type": "way", "id": 3, "tags": {"name": "Río Damas"}, "nodes": [20, 21]},
        ]
    }
    candidates = confluence_candidates(body)
    assert len(candidates) == 1
    assert candidates[0]["osm_node_id"] == 11
    assert candidates[0]["damas_way_ids"] == [1]
    assert candidates[0]["status"] == "candidate_from_osm_topology_not_verified_outlet"


def test_terrain_probe_does_not_accept_an_unbounded_download():
    with pytest.raises(ValueError):
        tiles_for_bounds([-80, -4, -76, 0])


@pytest.mark.parametrize("status,body", [(406, b"Unavailable"), (200, b"<html>Not JSON</html>")])
def test_unusable_drainage_responses_leave_evidence_without_verified_outlet(tmp_path, status, body):
    with httpx.Client(
        transport=httpx.MockTransport(lambda request: httpx.Response(status, content=body))
    ) as client:
        with pytest.raises((ValueError, httpx.HTTPStatusError)):
            inspect_drainage(client=client, evidence_root=tmp_path)
    attempts = list(tmp_path.glob("*/attempt.json"))
    assert len(attempts) == 1
    assert load_json(attempts[0].read_bytes())["status"] == "rejected"
    assert not list(tmp_path.glob("*/inspection.json"))


def test_cli_status_and_seed_are_persistent_and_explicit(tmp_path, monkeypatch, capsys):
    monkeypatch.setenv("VIGIA_DB_PATH", str(tmp_path / "cli.sqlite3"))
    assert main(["seed-demo"]) == 0
    assert load_json(capsys.readouterr().out)["execution_mode"] == "demo"
    assert main(["status"]) == 0
    result = load_json(capsys.readouterr().out)
    assert result["risk_snapshots"] == 4
    assert result["risk_mode"] == "operational"
