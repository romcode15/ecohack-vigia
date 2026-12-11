"""F2 parity, authorization, lifecycle and web-cookie acceptance."""

from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import timedelta
from threading import Barrier

import pytest
from fastapi.testclient import TestClient
from test_storage_parity import postgres_schema as postgres_schema
from test_storage_parity import settings as settings

from vigia_api.governance import ControlError
from vigia_api.installations import Installations
from vigia_api.main import create_app
from vigia_api.report_territory import reporting_cells
from vigia_api.timeutil import instant, iso

NOW = instant("2026-12-10T16:00:00Z")
CELLS = sorted(reporting_cells())
REGISTER = {"platform": "android", "consent": True, "consent_version": "zones-v1"}


@pytest.fixture
def client(settings):
    moment = [NOW]
    app = create_app(settings, clock=lambda: moment[0])
    with TestClient(app) as http:
        http.moment = moment
        yield http


def enroll(client):
    response = client.post("/api/v1/installations", json=REGISTER)
    assert response.status_code == 201
    value = response.json()
    return value, {"Authorization": "Bearer " + value["credential"]}


def test_identity_is_private_and_ids_do_not_authorize(client):
    first, auth = enroll(client)
    second, other = enroll(client)
    assert first["installation_id"] != second["installation_id"]
    response = client.get("/api/v1/installations/me", headers=auth)
    body = response.json()
    assert response.headers["cache-control"] == "no-store"
    assert body["subscriptions"] == [] and body["preferences"]["yellow_24h"] is False
    assert body["push_status"] == "not_enabled"
    assert "credential" not in body and "credential_hash" not in body
    assert client.get("/api/v1/installations/me").status_code == 401
    assert (
        client.get(
            "/api/v1/installations/me",
            headers={"Authorization": "Bearer " + first["installation_id"]},
        ).status_code
        == 401
    )
    assert client.get("/api/v1/staff/me", headers=auth).status_code == 401
    assert (
        client.get("/api/v1/installations/" + first["installation_id"], headers=other).status_code
        == 404
    )


def test_consent_validation_and_no_location_or_labels(client):
    for changes in (
        {"consent": False},
        {"consent": 1},
        {"consent_version": "invented"},
        {"label": "private"},
    ):
        assert client.post("/api/v1/installations", json={**REGISTER, **changes}).status_code == 422
    _, auth = enroll(client)
    for cells in ([CELLS[0]] * 2, CELLS[:4], ["8866d36801fffff"], ["not-h3"], ["872830828ffffff"]):
        assert (
            client.put(
                "/api/v1/installations/me/subscriptions",
                headers=auth,
                json={"version": 0, "subscriptions": cells},
            ).status_code
            == 422
        )
    assert (
        client.put(
            "/api/v1/installations/me/subscriptions",
            headers=auth,
            json={"version": 0, "subscriptions": [CELLS[0]], "label": "Casa"},
        ).status_code
        == 422
    )
    assert client.get("/api/v1/installations/me", headers=auth).json()["version"] == 0


def test_idempotency_versions_and_installation_isolation(client):
    _, auth = enroll(client)
    _, other = enroll(client)
    payload = {"version": 0, "subscriptions": CELLS[:3]}
    saved = client.put("/api/v1/installations/me/subscriptions", headers=auth, json=payload).json()
    assert saved["version"] == 1 and saved["subscriptions"] == CELLS[:3]
    assert (
        client.put("/api/v1/installations/me/subscriptions", headers=auth, json=payload).json()
        == saved
    )
    assert client.get("/api/v1/installations/me", headers=other).json()["subscriptions"] == []
    stale = client.put(
        "/api/v1/installations/me/subscriptions",
        headers=auth,
        json={"version": 0, "subscriptions": []},
    )
    assert stale.status_code == 409
    prefs = {**saved["preferences"], "preventive_24h": False}
    current = client.put(
        "/api/v1/installations/me/preferences",
        headers=auth,
        json={"version": 1, "preferences": prefs},
    ).json()
    assert current["version"] == 2 and current["preferences"] == prefs
    assert (
        client.put(
            "/api/v1/installations/me/preferences",
            headers=auth,
            json={"version": 2, "preferences": {**prefs, "yellow_24h": True}},
        ).status_code
        == 422
    )
    assert (
        client.put(
            "/api/v1/installations/me/subscriptions",
            headers=auth,
            json={"version": 2, "subscriptions": []},
        ).json()["subscriptions"]
        == []
    )


def test_rotation_confirmation_and_expiry_are_separate(client):
    _, auth = enroll(client)
    first = client.post("/api/v1/installations/me/credential/rotate", headers=auth).json()
    pending = {"Authorization": "Bearer " + first["credential"]}
    assert (
        client.get("/api/v1/installations/me", headers=pending).json()["credential_pending"] is True
    )
    assert client.get("/api/v1/installations/me", headers=auth).status_code == 200
    client.moment[0] += timedelta(minutes=6)
    assert client.get("/api/v1/installations/me", headers=pending).status_code == 401
    assert client.get("/api/v1/installations/me", headers=auth).status_code == 200
    second = client.post("/api/v1/installations/me/credential/rotate", headers=auth).json()
    fresh = {"Authorization": "Bearer " + second["credential"]}
    assert (
        client.post("/api/v1/installations/me/credential/confirm", headers=fresh).status_code == 204
    )
    assert (
        client.post("/api/v1/installations/me/credential/confirm", headers=fresh).status_code == 204
    )
    assert client.get("/api/v1/installations/me", headers=auth).status_code == 401
    assert (
        client.get("/api/v1/installations/me", headers=fresh).json()["credential_pending"] is False
    )


def test_revoke_cascades_and_restart_preserves_state(client, settings):
    state, auth = enroll(client)
    client.put(
        "/api/v1/installations/me/subscriptions",
        headers=auth,
        json={"version": 0, "subscriptions": [CELLS[0]]},
    )
    with TestClient(create_app(settings, clock=lambda: NOW)) as restarted:
        assert restarted.get("/api/v1/installations/me", headers=auth).json()["subscriptions"] == [
            CELLS[0]
        ]
        assert restarted.delete("/api/v1/installations/me", headers=auth).status_code == 204
    assert client.get("/api/v1/installations/me", headers=auth).status_code == 401
    with Installations(client.app.state.store).control.transaction() as q:
        for table in ("installations", "installation_subscriptions", "installation_preferences"):
            assert (
                q(
                    f"SELECT count(*) AS n FROM @{table} WHERE installation_id=?",
                    (state["installation_id"],),
                ).fetchone()["n"]
                == 0
            )


def test_idle_expiry_and_request_body_limit(client):
    _, auth = enroll(client)
    assert (
        client.put(
            "/api/v1/installations/me/subscriptions", headers=auth, content=b"x" * 8193
        ).status_code
        == 413
    )
    client.moment[0] += timedelta(days=31)
    assert client.get("/api/v1/installations/me", headers=auth).status_code == 401
    enroll(client)
    with Installations(client.app.state.store).control.transaction() as q:
        assert q("SELECT count(*) AS n FROM @installations").fetchone()["n"] == 1


def test_concurrent_updates_have_one_winner(client):
    state, auth = enroll(client)
    controls = Installations(client.app.state.store)
    barrier = Barrier(2)

    def change(cell):
        barrier.wait(10)
        try:
            return controls.replace([state["credential"]], iso(NOW), 0, subscriptions=[cell])[
                "version"
            ]
        except ControlError as error:
            return error.status

    with ThreadPoolExecutor(max_workers=2) as pool:
        assert sorted(pool.map(change, CELLS[:2])) == [1, 409]
    assert client.get("/api/v1/installations/me", headers=auth).json()["version"] == 1


def test_web_cookie_csrf_origin_and_native_credential_are_separate(settings):
    config = replace(settings, allowed_origins=("https://app.example.test",))
    with TestClient(
        create_app(config, clock=lambda: NOW), base_url="https://api.example.test"
    ) as http:
        origin = {"Origin": "https://app.example.test"}
        response = http.post(
            "/api/v1/installations", json={**REGISTER, "platform": "web"}, headers=origin
        )
        assert response.status_code == 201
        body = response.json()
        assert "credential" not in body
        header = response.headers["set-cookie"]
        assert "HttpOnly" in header and "Secure" in header and "SameSite=strict" in header
        assert http.get("/api/v1/installations/me").status_code == 200
        mutation = {"version": 0, "subscriptions": [CELLS[0]]}
        assert (
            http.put(
                "/api/v1/installations/me/subscriptions", json=mutation, headers=origin
            ).status_code
            == 403
        )
        headers = {**origin, "X-Vigia-Installation-CSRF": body["csrf_token"]}
        assert (
            http.put(
                "/api/v1/installations/me/subscriptions", json=mutation, headers=headers
            ).status_code
            == 200
        )
        assert (
            http.get(
                "/api/v1/installations/me", headers={"Origin": "https://evil.example"}
            ).status_code
            == 403
        )
        assert (
            http.put(
                "/api/v1/installations/me/subscriptions",
                json=mutation,
                headers={"X-Vigia-Installation-CSRF": body["csrf_token"]},
            ).status_code
            == 403
        )
        assert (
            http.get(
                "/api/v1/installations/me",
                headers={"Authorization": "Bearer " + http.cookies["vigia_installation"]},
            ).status_code
            == 401
        )
        rotated = http.post("/api/v1/installations/me/credential/rotate", headers=headers)
        assert rotated.json() == {"confirmation_required": True}
        pending = http.get("/api/v1/installations/me").json()
        assert pending["credential_pending"] is True
        headers["X-Vigia-Installation-CSRF"] = pending["csrf_token"]
        assert (
            http.post("/api/v1/installations/me/credential/confirm", headers=headers).status_code
            == 204
        )
        final = http.get("/api/v1/installations/me").json()
        headers["X-Vigia-Installation-CSRF"] = final["csrf_token"]
        assert http.delete("/api/v1/installations/me", headers=headers).status_code == 204
        assert http.get("/api/v1/installations/me").status_code == 401


def test_enrollment_is_rate_limited(client):
    for _ in range(20):
        enroll(client)
    assert client.post("/api/v1/installations", json=REGISTER).status_code == 429
