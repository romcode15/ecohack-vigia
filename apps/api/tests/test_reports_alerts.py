import sqlite3

import pytest
from fastapi.testclient import TestClient

from vigia_api.config import Settings
from vigia_api.main import create_app
from vigia_api.timeutil import instant

NOW = "2026-12-08T18:00:00Z"
CELL = "868e6c62fffffff"


@pytest.fixture
def client(tmp_path):
    app = create_app(
        Settings(database=tmp_path / "v1.sqlite3", risk_mode="operational"),
        clock=lambda: instant(NOW),
    )
    with TestClient(app) as test_client:
        yield test_client


def report(**changes):
    body = {
        "hazard": "flood",
        "description": "  El agua cubre la vía junto al puente.  ",
        "cell_id": CELL,
        "reported_at": "2026-12-08T12:55:00-05:00",
    }
    body.update(changes)
    return body


def test_report_is_stored_and_confirmed(client, tmp_path):
    response = client.post("/api/v1/reports", json=report())
    assert response.status_code == 201, response.json()
    body = response.json()
    assert body["status"] == "received"
    assert body["report_id"].startswith("rep_")
    with sqlite3.connect(tmp_path / "v1.sqlite3") as db:
        row = db.execute(
            "SELECT hazard, description, cell_id, reported_at, review_status FROM citizen_reports"
        ).fetchone()
    assert row == (
        "flood",
        "El agua cubre la vía junto al puente.",
        CELL,
        "2026-12-08T17:55:00.000Z",
        "pending",
    )
    assert client.get("/health").json()["citizen_reports"] == 1


def test_report_without_cell_is_accepted(client):
    response = client.post("/api/v1/reports", json=report(cell_id=None, hazard="road"))
    assert response.status_code == 201


@pytest.mark.parametrize(
    "changes",
    [
        {"hazard": "fire"},
        {"description": "   "},
        {"description": "x" * 501},
        {"cell_id": "no-es-h3"},
        {"reported_at": "2026-12-08T12:55:00"},
        {"reported_at": "2026-12-09T18:00:00Z"},
        {"name": "Ana"},
    ],
)
def test_invalid_reports_are_rejected_and_not_stored(client, changes):
    response = client.post("/api/v1/reports", json=report(**changes))
    assert response.status_code == 422
    assert client.get("/health").json()["citizen_reports"] == 0


def test_active_alerts_is_explicitly_empty(client):
    response = client.get("/api/v1/alerts/active")
    assert response.status_code == 200
    assert response.json() == {
        "alerts": [],
        "generated_at": "2026-12-08T18:00:00.000Z",
        "source": "risk_snapshot",
    }


def test_cors_preflight_allows_report_post_from_dev_origin(tmp_path, monkeypatch):
    monkeypatch.setenv("VIGIA_DEV_ORIGINS", "http://192.168.1.20:8081")
    monkeypatch.setenv("VIGIA_DB_PATH", str(tmp_path / "cors.sqlite3"))
    with TestClient(create_app(Settings.from_env())) as test_client:
        response = test_client.options(
            "/api/v1/reports",
            headers={
                "Origin": "http://192.168.1.20:8081",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://192.168.1.20:8081"
    assert "POST" in response.headers["access-control-allow-methods"]


def test_status_declares_v1_capabilities(client):
    capabilities = client.get("/api/v1/status").json()["capabilities"]
    assert capabilities["citizen_reports"] is True
    assert capabilities["active_alerts"] is True
