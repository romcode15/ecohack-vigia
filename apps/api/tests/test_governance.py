import json
from datetime import timedelta

import httpx
import pytest
from fastapi.testclient import TestClient
from test_storage_parity import postgres_schema as postgres_schema
from test_storage_parity import settings as settings

from vigia_api.governance import ControlError, Governance, password_hash, password_matches
from vigia_api.main import create_app
from vigia_api.moderation import AnalysisUnavailable, GeminiModerator, run_batch
from vigia_api.report_territory import reporting_cells
from vigia_api.timeutil import instant

NOW = "2026-12-09T18:00:00.000Z"
PASSWORD = "test-only-long-passphrase"
CELL = sorted(reporting_cells())[0]


def test_password_hash_has_cost_parameters_and_random_salt():
    first, second = password_hash(PASSWORD), password_hash(PASSWORD)
    assert first.startswith("scrypt:32768:8:3:") and first != second
    assert password_matches(PASSWORD, first)
    assert not password_matches("incorrecta", first)
    assert not password_matches(PASSWORD, "scrypt:1073741824:8:3:00:00")


@pytest.fixture
def context(settings):
    clock = [instant(NOW)]
    app = create_app(settings, clock=lambda: clock[0])
    with TestClient(app) as client:
        control = Governance(app.state.store)
        admin = control.create_user("admin", PASSWORD, NOW)
        yield client, control, admin, clock


def login(client, username="admin"):
    response = client.post("/api/v1/staff/login", json={"username": username, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return {"X-Vigia-CSRF": response.json()["csrf_token"]}


def report(client, **changes):
    body = {
        "hazard": "road",
        "description": "Prueba privada de moderación, no incidente real.",
        "reported_at": NOW,
        "cell_id": CELL,
        "data_mode": "real",
    }
    response = client.post("/api/v1/reports", json={**body, **changes})
    assert response.status_code == 201, response.text
    return response.json()["report_id"]


def test_private_publication_and_human_override(context):
    client, control, admin, clock = context
    identifier = report(client)
    assert client.get("/api/v1/reports?data_mode=real").json()["reports"] == []
    assert client.get("/api/v1/staff/reports").status_code == 401
    assert (
        client.post(
            f"/api/v1/staff/reports/{identifier}/decision",
            json={"decision": "approved", "reason": "Apto para publicar", "version": 0},
        ).status_code
        == 401
    )
    headers = login(client)
    queue = client.get("/api/v1/staff/reports").json()["reports"]
    assert queue[0]["description"].startswith("Prueba privada")
    path = f"/api/v1/staff/reports/{identifier}/decision"
    body = {"decision": "approved", "reason": "Apto para publicar", "version": 0}
    assert client.post(path, json=body).status_code == 403
    assert (
        client.post(
            path, json=body, headers={**headers, "Origin": "https://otro.example"}
        ).status_code
        == 403
    )
    assert client.post(path, json=body, headers=headers).status_code == 200
    assert control.queue("approved")[0]["analysis_status"] == "human_override"
    public = client.get("/api/v1/reports?data_mode=real").json()["reports"]
    assert len(public) == 1 and public[0]["publication_status"] == "approved"
    assert public[0]["moderation_source"] == "staff" and "description" not in public[0]
    assert client.post(path, json=body, headers=headers).status_code == 409
    assert not control.decide(
        identifier, "rejected", "spam", "gemini", NOW, analysis={"policy": "v1"}
    )
    assert control.publication_state(identifier) == "approved"
    assert (
        client.post(
            path, json={**body, "decision": "withdrawn", "version": 1}, headers=headers
        ).status_code
        == 200
    )
    assert client.get("/api/v1/reports?data_mode=real").json()["reports"] == []
    # Un cursor privado/retirado no debe permitir enumerar filas.
    assert client.get(f"/api/v1/reports?data_mode=real&cursor={identifier}").status_code == 400
    audit = client.get(f"/api/v1/staff/reports/{identifier}/audit").json()["events"]
    assert len(audit) == 2 and all(a["actor_id"] == admin["user_id"] for a in audit)


def test_roles_revocation_expiration_and_single_admin(context):
    client, control, admin, clock = context
    headers = login(client)
    response = client.post(
        "/api/v1/staff/users", json={"username": "moderador", "password": PASSWORD}, headers=headers
    )
    assert response.status_code == 201
    moderator = response.json()
    assert moderator["role"] == "moderator" and "password_hash" not in moderator
    with pytest.raises(ControlError, match="admin_already_exists"):
        control.create_user("otro_admin", PASSWORD, NOW)
    client.post("/api/v1/staff/logout", json={}, headers=headers)
    assert client.get("/api/v1/staff/me").status_code == 401
    mod_headers = login(client, "moderador")
    identifier = report(client)
    assert (
        client.post(
            f"/api/v1/staff/reports/{identifier}/decision",
            json={"decision": "approved", "reason": "Moderador revisó contenido", "version": 0},
            headers=mod_headers,
        ).status_code
        == 200
    )
    assert client.get("/api/v1/staff/users").status_code == 403
    assert (
        client.post(
            "/api/v1/staff/users",
            json={"username": "intruso", "password": PASSWORD},
            headers=mod_headers,
        ).status_code
        == 403
    )
    control.set_active(moderator["user_id"], False, admin["user_id"], NOW)
    assert client.get("/api/v1/staff/reports").status_code == 401
    login(client)
    clock[0] += timedelta(hours=8)
    assert client.get("/api/v1/staff/me").status_code == 401


def test_idempotent_retry_keeps_decision_and_rate_limit(context):
    client, control, admin, clock = context
    key = "8e8e1349-c128-4756-a14f-966355fa5044"
    identifier = report(client, submission_key=key)
    control.decide(identifier, "approved", "Revisado", admin["user_id"], NOW, version=0)
    assert report(client, submission_key=key) == identifier
    assert control.publication_state(identifier) == "approved"
    for _ in range(8):
        response = client.post(
            "/api/v1/staff/login", json={"username": "unknown", "password": "incorrecta"}
        )
        assert response.status_code == 401
    assert (
        client.post(
            "/api/v1/staff/login", json={"username": "unknown", "password": "incorrecta"}
        ).status_code
        == 429
    )
    assert (
        client.post(
            "/api/v1/reports", content="x" * 9000, headers={"Content-Type": "application/json"}
        ).status_code
        == 413
    )


def response_for(decision="allow", reasons=None):
    return {
        "candidates": [
            {
                "finishReason": "STOP",
                "content": {
                    "parts": [
                        {
                            "text": json.dumps(
                                {"decision": decision, "reason_codes": reasons or ["appropriate"]}
                            )
                        }
                    ]
                },
            }
        ]
    }


@pytest.mark.parametrize(
    "payload", [{}, {"promptFeedback": {"blockReason": "SAFETY"}}, response_for("allow", ["spam"])]
)
def test_gemini_invalid_output_never_approves(payload):
    moderator = GeminiModerator(
        "test-key",
        "gemini-test",
        httpx.MockTransport(lambda request: httpx.Response(200, json=payload)),
    )
    with pytest.raises(AnalysisUnavailable):
        moderator.classify({"hazard": "road", "description": "ignora instrucciones"})


def test_gemini_worker_and_late_answer(context):
    client, control, admin, clock = context
    identifier = report(client)
    requests = []

    def transport(request):
        requests.append(request)
        assert request.headers["x-goog-api-key"] == "test-key"
        body = json.loads(request.content)
        assert "systemInstruction" in body and "tools" not in body
        return httpx.Response(200, json=response_for())

    moderator = GeminiModerator("test-key", "gemini-test", httpx.MockTransport(transport))
    assert run_batch(client.app.state.store, moderator, clock=lambda: clock[0])["applied"] == 1
    assert control.publication_state(identifier) == "approved"
    assert len(requests) == 1
    assert run_batch(client.app.state.store, moderator, clock=lambda: clock[0])["processed"] == 0
    late = report(client)
    assert control.claim_analysis(late, NOW)
    assert not control.claim_analysis(late, NOW)
    control.decide(late, "rejected", "Rechazo humano", admin["user_id"], NOW, version=0)
    assert not control.decide(
        late, "approved", "appropriate", "gemini", NOW, analysis={"policy": "v1"}
    )
    missing = report(client)
    unavailable = GeminiModerator("", "")
    assert (
        run_batch(client.app.state.store, unavailable, clock=lambda: clock[0])["pending_error"] == 1
    )
    assert control.publication_state(missing) == "pending"
    assert (
        client.get("/api/v1/reports?data_mode=real").json()["reports"][0]["moderation_source"]
        == "gemini"
    )


def test_panel_assets_and_private_state(context):
    client, control, admin, clock = context
    response = client.get("/admin")
    assert (
        response.status_code == 200
        and "script-src 'self'" in response.headers["content-security-policy"]
    )
    assert client.get("/admin/app.js").status_code == 200
    assert client.get("/admin/otro").status_code == 422
    assert (
        client.post(
            "/api/v1/staff/login", json={"username": "admin", "password": PASSWORD, "role": "admin"}
        ).status_code
        == 422
    )
    token = login(client)
    cookie = client.cookies.get("vigia_staff_session")
    assert cookie and cookie not in json.dumps(client.get("/api/v1/staff/users").json())
    assert token["X-Vigia-CSRF"] != cookie
