from datetime import timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from test_storage_parity import postgres_schema as postgres_schema
from test_storage_parity import settings as settings

from vigia_api.governance import Governance
from vigia_api.main import create_app
from vigia_api.report_territory import reporting_cells
from vigia_api.timeutil import instant

NOW = "2026-12-11T17:00:00.000Z"
ORIGIN = {"Origin": "http://testserver"}


@pytest.fixture
def context(settings):
    clock = [instant(NOW)]
    app = create_app(settings, clock=lambda: clock[0])
    with TestClient(app) as client:
        yield client, Governance(app.state.store), clock


def body():
    return {
        "hazard": "road",
        "description": "Prueba aislada; no incidente real.",
        "cell_id": sorted(reporting_cells())[0],
        "data_mode": "real",
        "reported_at": NOW,
        "submission_key": str(uuid4()),
    }


def native(client):
    response = client.post("/api/v1/reports/receipt", json={"platform": "android"})
    assert response.status_code == 200
    return {"Authorization": "Bearer " + response.json()["credential"]}


def decide(control, report, status, reason="spam"):
    admin = control.create_user("admin", "test-only-long-password", NOW)
    assert control.decide(report, status, reason, admin["user_id"], NOW, version=0)


def test_legacy_apk_can_read_reports_after_new_category_is_published(context):
    client, control, _ = context
    admin = control.create_user("admin", "test-only-long-password", NOW)
    for hazard in ["other", "road", "sinkhole"]:
        result = client.post("/api/v1/reports", json={**body(), "hazard": hazard})
        assert result.status_code == 201
        assert control.decide(
            result.json()["report_id"], "approved", "appropriate", admin["user_id"], NOW, version=0
        )
    old = client.get("/api/v1/reports?data_mode=real&limit=1").json()
    assert [r["hazard"] for r in old["reports"]] == ["road"] and old["next_cursor"] is None
    current = client.get("/api/v1/reports?data_mode=real&categories_version=2").json()
    assert {r["hazard"] for r in current["reports"]} == {"road", "other", "sinkhole"}


def test_native_owner_status_and_rejection_reason_are_private(context):
    client, control, _ = context
    owner, other = native(client), native(client)
    response = client.post("/api/v1/reports", json=body(), headers=owner)
    assert response.status_code == 201 and response.json()["receipt_tracking"]
    identifier = response.json()["report_id"]
    assert client.get("/api/v1/reports/mine").status_code == 401
    assert client.get("/api/v1/reports/mine", headers=other).json()["reports"] == []
    pending = client.get("/api/v1/reports/mine", headers=owner)
    assert "no-store" in pending.headers["cache-control"]
    assert pending.json()["reports"][0]["publication_status"] == "pending"
    decide(control, identifier, "rejected")
    result = client.get("/api/v1/reports/mine", headers=owner).json()["reports"][0]
    assert result["publication_status"] == "rejected" and result["version"] == 1
    assert "Publicidad" in result["reason"]
    assert not {"description", "receipt_hash", "submission_key", "decided_by"} & result.keys()
    assert client.get("/api/v1/reports?data_mode=real").json()["reports"] == []


def test_retries_cannot_take_over_someone_elses_receipt(context):
    client, _, _ = context
    first, second, payload = native(client), native(client), body()
    original = client.post("/api/v1/reports", json=payload, headers=first).json()
    retry = client.post("/api/v1/reports", json=payload, headers=first).json()
    attacker = client.post("/api/v1/reports", json=payload, headers=second).json()
    assert retry["report_id"] == attacker["report_id"] == original["report_id"]
    assert retry["receipt_tracking"] and not attacker["receipt_tracking"]
    assert client.get("/api/v1/reports/mine", headers=second).json()["reports"] == []
    assert len(client.get("/api/v1/reports/mine", headers=first).json()["reports"]) == 1


def test_web_cookie_csrf_foreign_origin_and_forget(context):
    client, _, _ = context
    enrolled = client.post("/api/v1/reports/receipt", json={"platform": "web"}, headers=ORIGIN)
    assert enrolled.status_code == 200
    assert "credential" not in enrolled.json()
    cookie = enrolled.headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=strict" in cookie and "Path=/api/v1/reports" in cookie
    auth = {**ORIGIN, "X-Vigia-Report-CSRF": enrolled.json()["csrf_token"]}
    assert client.post("/api/v1/reports", json=body(), headers=auth).json()["receipt_tracking"]
    assert len(client.get("/api/v1/reports/mine").json()["reports"]) == 1
    assert (
        client.get(
            "/api/v1/reports/mine", headers={"Origin": "https://foreign.invalid"}
        ).status_code
        == 403
    )
    assert client.delete("/api/v1/reports/receipt", headers=ORIGIN).status_code == 403
    assert client.delete("/api/v1/reports/receipt", headers=auth).status_code == 204
    assert client.get("/api/v1/reports/mine").status_code == 401


def test_legacy_reports_cannot_be_claimed_and_free_text_audit_is_not_exposed(context):
    client, control, _ = context
    payload = body()
    legacy = client.post("/api/v1/reports", json=payload).json()
    owner = native(client)
    retry = client.post("/api/v1/reports", json=payload, headers=owner).json()
    assert retry["report_id"] == legacy["report_id"] and not retry["receipt_tracking"]
    assert client.get("/api/v1/reports/mine", headers=owner).json()["reports"] == []
    own = client.post("/api/v1/reports", json=body(), headers=owner).json()
    decide(control, own["report_id"], "rejected", "Nota interna de coordinación no publicable")
    response = client.get("/api/v1/reports/mine", headers=owner)
    assert "Nota interna" not in response.text
    assert response.json()["reports"][0]["reason"]


def test_forgetting_owner_keeps_publication_and_retention_is_bounded(context):
    client, control, clock = context
    owner = native(client)
    identifier = client.post("/api/v1/reports", json=body(), headers=owner).json()["report_id"]
    decide(control, identifier, "approved")
    assert (
        client.get("/api/v1/reports/mine", headers=owner).json()["reports"][0]["publication_status"]
        == "approved"
    )
    clock[0] += timedelta(days=30, seconds=1)
    assert client.get("/api/v1/reports/mine", headers=owner).json()["reports"] == []
    assert client.delete("/api/v1/reports/receipt", headers=owner).status_code == 204
    assert (
        client.get("/api/v1/reports?data_mode=real").json()["reports"][0]["report_id"] == identifier
    )
