import sqlite3

import h3
import pytest
from fastapi.testclient import TestClient

from vigia_api.config import Settings
from vigia_api.main import create_app
from vigia_api.timeutil import instant

NOW = "2026-12-08T18:00:00Z"
CELL = h3.latlng_to_cell(-0.3235, -78.9977, 7)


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
        "data_mode": "demonstration",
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


def test_report_without_location_is_rejected(client):
    response = client.post("/api/v1/reports", json=report(cell_id=None, hazard="road"))
    assert response.status_code == 422


@pytest.mark.parametrize(
    "changes",
    [
        {"hazard": "fire"},
        {"description": "   "},
        {"description": "x" * 501},
        {"cell_id": "no-es-h3"},
        {"cell_id": h3.latlng_to_cell(-0.2, -78.5, 7)},
        {"data_mode": "legacy_unclassified"},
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
        "emission_status": "not_enabled",
        "push_enabled": False,
        "notice": (
            "Vincula tus zonas para consultar avisos privados. La lista vacía no evalúa peligro."
        ),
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
    assert capabilities["private_alert_inbox"] is True
    assert capabilities["notifications"] is False
    assert capabilities["report_map"] is True


def test_modes_categories_and_pagination_never_mix(client):
    from vigia_api.governance import Governance

    controls = Governance(client.app.state.store)
    admin = controls.create_user("admin", "test-only-long-password", NOW)
    for mode in ("real", "demonstration"):
        for hazard in ("flood", "landslide", "road"):
            response = client.post("/api/v1/reports", json=report(data_mode=mode, hazard=hazard))
            assert response.status_code == 201
            if mode == "real":
                controls.decide(
                    response.json()["report_id"],
                    "approved",
                    "Prueba de paginación",
                    admin["user_id"],
                    NOW,
                    version=0,
                )
    page = client.get("/api/v1/reports?data_mode=real&limit=2").json()
    assert len(page["reports"]) == 2 and page["next_cursor"]
    second = client.get(
        "/api/v1/reports", params={"data_mode": "real", "limit": 2, "cursor": page["next_cursor"]}
    ).json()
    rows = page["reports"] + second["reports"]
    assert len({r["report_id"] for r in rows}) == 3
    assert all(r["data_mode"] == "real" and "description" not in r for r in rows)
    assert second["next_cursor"] is None
    assert (
        client.get(
            "/api/v1/reports", params={"data_mode": "demonstration", "cursor": page["next_cursor"]}
        ).status_code
        == 400
    )
    filtered = client.get("/api/v1/reports?data_mode=demonstration&hazard=road").json()
    assert len(filtered["reports"]) == 1 and filtered["reports"][0]["hazard"] == "road"
    assert client.get("/api/v1/reports").status_code == 422


def test_sinkhole_and_other_categories_are_accepted_and_filtered(client):
    for hazard in ("sinkhole", "other"):
        body = report(data_mode="demonstration", hazard=hazard)
        assert client.post("/api/v1/reports", json=body).status_code == 201
        params = {"data_mode": "demonstration", "hazard": hazard}
        rows = client.get("/api/v1/reports", params=params).json()["reports"]
        assert [r["hazard"] for r in rows] == [hazard]
    assert client.post("/api/v1/reports", json=report(hazard="volcano")).status_code == 422


def test_province_contains_concordia_and_accepts_reports_without_preventive_data(client):
    territory = client.get("/api/v1/report-zones").json()
    concordia = h3.latlng_to_cell(-0.003, -79.383, 7)
    assert concordia in {f["id"] for f in territory["features"]}
    assert client.post("/api/v1/reports", json=report(cell_id=concordia)).status_code == 201
    assert client.get("/api/v1/pilot/latest-replay").status_code == 503
    rows = client.get("/api/v1/reports?data_mode=demonstration").json()["reports"]
    assert rows[0]["cell_id"] == concordia


def test_demo_server_rejects_real_reports_even_with_shared_database(tmp_path):
    settings = Settings(database=tmp_path / "shared.sqlite3", risk_mode="demo")
    with TestClient(create_app(settings, clock=lambda: instant(NOW))) as demo:
        assert demo.post("/api/v1/reports", json=report(data_mode="real")).status_code == 422
        assert demo.post("/api/v1/reports", json=report()).status_code == 201
        assert demo.get("/api/v1/reports?data_mode=real").status_code == 422
    with TestClient(create_app(Settings(database=settings.database))) as operational:
        assert operational.get("/api/v1/reports?data_mode=real").json()["reports"] == []
        assert (
            len(operational.get("/api/v1/reports?data_mode=demonstration").json()["reports"]) == 1
        )


def test_migration_preserves_old_reports_without_assuming_their_mode(tmp_path):
    from vigia_api.store import Store

    path = tmp_path / "legacy.sqlite3"
    with sqlite3.connect(path) as db:
        db.execute(
            "CREATE TABLE citizen_reports (report_id TEXT PRIMARY KEY, hazard TEXT, "
            "description TEXT, cell_id TEXT, reported_at TEXT, received_at TEXT, "
            "review_status TEXT DEFAULT 'pending')"
        )
        db.execute(
            "INSERT INTO citizen_reports VALUES ('old','road','legacy',NULL,?,?, 'pending')",
            (NOW, NOW),
        )
        db.execute("PRAGMA user_version=2")
    store = Store(path)
    store.initialize()
    store.initialize()
    with store.connection() as db:
        assert (
            db.execute("SELECT data_mode FROM citizen_reports").fetchone()[0]
            == "legacy_unclassified"
        )
    assert store.reports("real", limit=100) == ([], None)
    assert store.reports("demonstration", limit=100) == ([], None)


def test_default_demo_database_is_separate(monkeypatch):
    monkeypatch.delenv("VIGIA_DB_PATH", raising=False)
    monkeypatch.setenv("VIGIA_RISK_MODE", "demo")
    demo = Settings.from_env().database
    monkeypatch.setenv("VIGIA_RISK_MODE", "operational")
    assert Settings.from_env().database != demo
