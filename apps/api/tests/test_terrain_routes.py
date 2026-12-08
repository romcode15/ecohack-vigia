from hashlib import sha256

from fastapi.testclient import TestClient

from vigia_api import terrain_routes
from vigia_api.config import Settings
from vigia_api.main import create_app
from vigia_api.timeutil import canonical


def test_pinned_terrain_is_exploratory_and_never_creates_a_risk_snapshot(tmp_path):
    with TestClient(create_app(Settings(database=tmp_path / "db"))) as client:
        for layer in ("basin", "streams"):
            response = client.get("/api/v1/terrain/damas-alluriquin/" + layer)
            assert response.status_code == 200, response.text
            assert response.headers["content-type"] == "application/geo+json"
            assert sha256(response.content).hexdigest() == response.headers["x-source-sha256"]
            doc = response.json()
            features = doc.get("features", [doc])
            assert features and all(f["properties"]["status"] == "exploratory" for f in features)
        assert client.get("/api/v1/terrain/tanty/basin").status_code == 503
        assert client.get("/api/v1/terrain/unknown/basin").status_code == 404
        assert client.get("/api/v1/risk-cells?hazard=flood&horizon_hours=6").status_code == 503


def test_terrain_missing_or_inconsistent_with_manifest_is_unavailable(tmp_path, monkeypatch):
    (tmp_path / "data/pilot").mkdir(parents=True)
    (tmp_path / "data/pilot/candidates.json").write_text(
        canonical({"candidates": [{"id": "test", "terrain_manifest": "manifest.json"}]})
    )
    monkeypatch.setattr(terrain_routes, "REPO_ROOT", tmp_path)
    with TestClient(create_app(Settings(database=tmp_path / "db"))) as client:
        assert client.get("/api/v1/terrain/test/basin").status_code == 503
        (tmp_path / "manifest.json").write_text(
            canonical(
                {
                    "pilot_id": "test",
                    "status": "exploratory_pending_local_review",
                    "operational_risk": False,
                    "files": {"basin.geojson": "wrong"},
                }
            )
        )
        (tmp_path / "basin.geojson").write_text("{}")
        assert client.get("/api/v1/terrain/test/basin").status_code == 503
