import pytest
from fastapi.testclient import TestClient

from vigia_api.config import Settings
from vigia_api.main import create_app, seed_demo
from vigia_api.timeutil import instant
from vigia_api.weather import get_point, make_capture


@pytest.fixture
def demo_client(tmp_path):
    app = create_app(
        Settings(database=tmp_path / "demo.sqlite3", risk_mode="demo"),
        clock=lambda: instant("2026-12-07T12:00:00Z"),
    )
    with TestClient(app) as client:
        yield client


@pytest.mark.parametrize(
    "hazard,horizon", [(h, t) for h in ["flood", "landslide"] for t in [6, 24]]
)
def test_mobile_endpoint_is_compatible_and_explicitly_demo(demo_client, hazard, horizon):
    response = demo_client.get(f"/api/v1/risk-cells?hazard={hazard}&horizon_hours={horizon}")
    assert response.status_code == 200, response.json()
    assert response.headers["content-type"] == "application/geo+json"
    assert response.headers["x-vigia-execution-mode"] == "demo"
    assert response.headers["cache-control"] == "no-store"
    body = response.json()
    assert body["metadata"]["hazard"] == hazard
    assert body["metadata"]["horizon_hours"] == horizon
    assert body["metadata"]["execution_mode"] == "demo"
    assert len(body["features"]) == 6


@pytest.mark.parametrize(
    "query",
    [
        "hazard=flood&hazard=landslide&horizon_hours=24",
        "hazard=flood&horizon_hours=24&horizon_hours=6",
        "hazard=flood&horizon_hours=24&unexpected=yes",
        "hazard=flood&horizon_hours=06",
    ],
)
def test_query_does_not_silently_ignore_ambiguous_fields(demo_client, query):
    assert demo_client.get("/api/v1/risk-cells?" + query).status_code == 400


def test_operational_does_not_fall_back_to_stored_demo(tmp_path):
    app = create_app(
        Settings(database=tmp_path / "op.sqlite3"), clock=lambda: instant("2026-12-07T12:00:00Z")
    )
    with TestClient(app) as client:
        seed_demo(app.state.store)
        response = client.get("/api/v1/risk-cells?hazard=flood&horizon_hours=24")
        assert response.status_code == 503
        assert response.json()["detail"]["code"] == "risk_not_ready"
        health = client.get("/health").json()
        assert health["risk_engine_implemented"] is False
        assert health["risk_snapshots"] == 4


def test_operational_snapshot_stops_being_served_when_expired(tmp_path, risk_document):
    now = [instant("2026-12-06T12:30:00Z")]
    app = create_app(Settings(database=tmp_path / "op.sqlite3"), clock=lambda: now[0])
    risk_document["metadata"]["execution_mode"] = "operational"
    # Controlled test data, never imported by the real CLI or used as evidence.
    for source in risk_document["metadata"]["sources"]:
        source["nature"] = "terrain_model"
    with TestClient(app) as client:
        app.state.store.import_risk(risk_document)
        assert client.get("/api/v1/risk-cells?hazard=flood&horizon_hours=24").status_code == 200
        now[0] = instant("2026-12-06T13:00:00Z")
        response = client.get("/api/v1/risk-cells?hazard=flood&horizon_hours=24")
        assert response.status_code == 503
        assert response.json()["detail"]["code"] == "risk_snapshot_unusable"


def test_weather_reads_stored_capture_and_separate_raw_body(demo_client, current_raw):
    metadata = make_capture(
        raw=current_raw,
        point=get_point("alluriquin-anchor"),
        nature="forecast",
        source_url="https://api.open-meteo.com/v1/forecast",
        retrieved_at="2026-12-06T22:40:41.890Z",
        reference_time="2026-12-06T22:00:00Z",
    )
    demo_client.app.state.store.save_weather(metadata, current_raw)
    response = demo_client.get("/api/v1/weather/points/alluriquin-anchor/latest")
    assert response.status_code == 200
    assert response.json()["freshness"]["status"] == "stale"
    assert response.json()["source"]["nature"] == "forecast"
    raw_response = demo_client.get("/api/v1/weather/captures/" + metadata["capture_id"] + "/raw")
    assert raw_response.content == current_raw
    assert raw_response.headers["x-source-sha256"] == metadata["source"]["sha256"]


def test_unavailable_points_and_captures_are_explicit(demo_client):
    assert demo_client.get("/api/v1/weather/points/unknown/latest").status_code == 404
    assert demo_client.get("/api/v1/weather/points/alluriquin-anchor/latest").status_code == 404
    assert demo_client.get("/api/v1/weather/captures/unknown").status_code == 404


def test_readonly_api_and_explicit_cors(demo_client):
    assert demo_client.post("/api/v1/risk-cells", json={}).status_code == 405
    allowed = demo_client.get("/health", headers={"Origin": "http://localhost:8081"})
    denied = demo_client.get("/health", headers={"Origin": "https://unlisted.example"})
    assert allowed.headers["access-control-allow-origin"] == "http://localhost:8081"
    assert "access-control-allow-origin" not in denied.headers
    assert demo_client.get("/openapi.json").status_code == 200
    assert demo_client.get("/contracts/risk-cells.schema.json").json()["$id"].endswith("0.1.3")
