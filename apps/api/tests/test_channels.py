"""API pública: la bandera del cliente nunca habilita datos de demostración."""

from dataclasses import replace

import pytest
from fastapi.testclient import TestClient
from test_storage_parity import postgres_schema as postgres_schema
from test_storage_parity import settings as settings

from vigia_api.config import Settings
from vigia_api.governance import Governance
from vigia_api.main import create_app
from vigia_api.report_territory import reporting_cells
from vigia_api.timeutil import instant

NOW = "2026-12-09T18:00:00.000Z"


@pytest.mark.parametrize("channel,risk_mode", [("otro", "operational"), ("publico", "demo")])
def test_invalid_channel_fails_before_opening_storage(channel, risk_mode):
    with pytest.raises(ValueError):
        Settings(channel=channel, risk_mode=risk_mode)


def test_channel_from_environment(monkeypatch):
    monkeypatch.setenv("VIGIA_CHANNEL", "publico")
    monkeypatch.setenv("VIGIA_RISK_MODE", "operational")
    assert Settings.from_env().channel == "publico"
    monkeypatch.setenv("VIGIA_CHANNEL", "typo")
    with pytest.raises(ValueError):
        Settings.from_env()


def test_public_cli_cannot_seed_or_import_demo(monkeypatch, tmp_path):
    from vigia_api.cli import main
    from vigia_api.config import REPO_ROOT

    monkeypatch.delenv("VIGIA_DATABASE_URL", raising=False)
    monkeypatch.setenv("VIGIA_CHANNEL", "publico")
    monkeypatch.setenv("VIGIA_RISK_MODE", "operational")
    database = tmp_path / "public.sqlite3"
    monkeypatch.setenv("VIGIA_DB_PATH", str(database))
    assert main(["seed-demo"]) == 1
    assert not database.exists()
    assert main(["import-risk", str(REPO_ROOT / "fixtures/risk-cells/flood-24h.demo.geojson")]) == 1
    malformed = tmp_path / "bad.json"
    malformed.write_text('{"not_a_risk_collection": true}', encoding="utf-8")
    assert main(["import-risk", str(malformed)]) == 1


def test_public_channel_rejects_demonstrations_and_preserves_private_publication(settings):
    config = replace(settings, channel="publico", risk_mode="operational")
    app = create_app(config, clock=lambda: instant(NOW))
    with TestClient(app) as client:
        body = {
            "hazard": "road", "description": "Prueba aislada del contrato público.",
            "reported_at": NOW, "cell_id": sorted(reporting_cells())[0],
            "data_mode": "demonstration",
        }
        assert client.get("/health").json()["risk_snapshots"] == 0
        assert client.post("/api/v1/reports", json=body).status_code == 422
        assert client.get("/api/v1/reports?data_mode=demonstration").status_code == 422
        assert client.get("/health").json()["citizen_reports"] == 0
        response = client.post("/api/v1/reports", json={**body, "data_mode": "real"})
        assert response.status_code == 201
        assert response.headers["X-Vigia-Channel"] == "publico"
        assert response.json()["publication_status"] == "pending"
        assert client.get("/api/v1/reports?data_mode=real").json()["reports"] == []
        identifier = response.json()["report_id"]
        assert client.get("/api/v1/staff/reports").status_code == 401
        assert client.post(f"/api/v1/staff/reports/{identifier}/decision", json={
            "decision": "approved", "reason": "Intento anónimo", "version": 0,
        }).status_code == 401
        controls = Governance(app.state.store)
        admin = controls.create_user("admin", "test-only-long-passphrase", NOW)
        controls.decide(identifier, "approved", "Contenido apto", admin["user_id"], NOW, version=0)
        public = client.get("/api/v1/reports?data_mode=real").json()["reports"]
        assert len(public) == 1
        assert public[0]["review_status"] == "pending"
        assert not {"description", "submission_key", "latitude", "longitude"} & public[0].keys()
        assert client.get("/api/v1/risk-cells?hazard=flood&horizon_hours=24").status_code == 503
        assert client.get("/api/v1/alerts/active").json()["push_enabled"] is False
