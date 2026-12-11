"""F4: controlled human decisions in isolated stores, never evidence of real incidents."""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from test_storage_parity import postgres_schema as postgres_schema
from test_storage_parity import settings as settings
from test_storage_parity import store as store

from vigia_api.alert_repository import AlertRepository
from vigia_api.governance import ControlError, Governance
from vigia_api.incidents import Incidents, active_coordination
from vigia_api.installations import Installations
from vigia_api.main import create_app
from vigia_api.notification_outbox import NotificationOutbox
from vigia_api.report_territory import reporting_cells
from vigia_api.timeutil import instant, iso

NOW = instant("2026-12-10T16:00:00Z")
AT = iso(NOW)
CELL = sorted(reporting_cells())[100]
PASSWORD = "test-only-private-incident-password"


def command(**body):
    return {"request_key": str(uuid4()), **body}


def setup(store, *, coordinating=True, permission=True):
    control = Governance(store)
    admin = control.create_user("admin", PASSWORD, AT)
    service = Incidents(store)
    if permission:
        service.grant(admin["user_id"], admin["user_id"], True, AT)
    if coordinating:
        service.coordination(admin["user_id"], command(version=0, active=True, minutes=480), AT)
    return service, admin["user_id"], control


def approved_report(store, control, actor, *, mode="real", approve=True):
    row = store.add_report(
        {
            "hazard": "landslide",
            "description": "CONTROLLED private text. <script>untrusted</script>",
            "cell_id": CELL,
            "reported_at": AT,
            "data_mode": mode,
        },
        received_at=AT,
    )
    control.ensure(row["report_id"])
    if approve:
        control.decide(
            row["report_id"], "approved", "Controlled content approval", actor, AT, version=0
        )
    return row["report_id"]


def review(version=0, at=NOW, effect="active_overflow", note="New controlled confirmation"):
    return command(
        version=version,
        effect=effect,
        reason="Human test review, not a real incident",
        evidence={
            "at": iso(at),
            "source": "reporter_confirmation",
            "reference": "PRIVATE controlled phone record",
            "notes": note,
        },
    )


def subscribe(store, cell=CELL, *, updates=True, at=NOW):
    service = Installations(store)
    state, token = service.register("android", iso(at))
    state = service.replace([token], iso(at), 0, subscriptions=[cell])
    service.replace(
        [token], iso(at), state["version"], preferences={**state["preferences"], "updates": updates}
    )
    return token


def inbox(store, token, at=NOW):
    return AlertRepository(store).page([token], iso(at))


def test_content_approval_is_not_evidence_or_an_alert(store):
    service, admin, control = setup(store)
    token = subscribe(store)
    identifier = approved_report(store, control, admin)
    assert service.for_report(admin, identifier, AT)["incident"] is None
    assert inbox(store, token)["alerts"] == []
    assert NotificationOutbox(store).claim(AT) is None


def test_explicit_permission_even_for_admin_and_expiring_coordination(store):
    service, admin, control = setup(store, permission=False, coordinating=False)
    identifier = approved_report(store, control, admin)
    with pytest.raises(ControlError, match="permission_required"):
        service.review(admin, identifier, review(), AT)
    service.grant(admin, admin, True, AT)
    with pytest.raises(ControlError, match="coordination_inactive"):
        service.review(admin, identifier, review(), AT)
    service.coordination(admin, command(version=0, active=True, minutes=1), AT)
    later = iso(NOW + timedelta(minutes=1))
    with pytest.raises(ControlError, match="coordination_inactive"):
        service.review(admin, identifier, review(), later)
    with service.control.transaction() as q:
        assert not active_coordination(q, later)["active"]


def test_old_evidence_is_expired_without_being_resolved_or_notified(store):
    service, admin, control = setup(store)
    token = subscribe(store)
    identifier = approved_report(store, control, admin)
    result = service.review(admin, identifier, review(at=NOW - timedelta(hours=2)), AT)
    value = service.private_detail(admin, result["incident_id"], AT)["public"]
    assert value["validity"] == "expired" and value["attention"] == "pending"
    assert value["valid_until"] == iso(NOW - timedelta(hours=1))
    assert inbox(store, token)["alerts"] == []


def test_review_is_private_idempotent_and_effect_independent_of_report_category(store):
    service, admin, control = setup(store)
    token = subscribe(store)
    identifier = approved_report(store, control, admin)
    payload = review(effect="bridge_impassable")
    result = service.review(admin, identifier, payload, AT)
    assert service.review(admin, identifier, payload, AT)["replayed"]
    alert = inbox(store, token)["alerts"][0]
    original = alert["original"]
    assert original["kind"] == "incident" and original["effect"] == "bridge_impassable"
    assert (
        original["hazard"] is None
        and original["level"] is None
        and original["horizon_hours"] is None
    )
    assert "PRIVATE" not in str(inbox(store, token)) and "script" not in str(original)
    assert original["valid_until"] == iso(NOW + timedelta(hours=24))
    detail = AlertRepository(store).detail([token], AT, alert["id"])
    assert detail["incident_current"]["incident_id"] == result["incident_id"]
    assert len(detail["history"]) == 1


def test_future_evidence_and_reusing_a_command_for_other_data_rejected(store):
    service, admin, control = setup(store)
    identifier = approved_report(store, control, admin)
    with pytest.raises(ControlError, match="future"):
        service.review(admin, identifier, review(at=NOW + timedelta(seconds=1)), AT)
    payload = review()
    service.review(admin, identifier, payload, AT)
    with pytest.raises(ControlError, match="operation_conflict"):
        service.review(admin, identifier, {**payload, "effect": "road_closed"}, AT)


def test_renewal_requires_new_dated_information_and_does_not_emit_if_effect_unchanged(store):
    service, admin, control = setup(store)
    token = subscribe(store)
    identifier = approved_report(store, control, admin)
    service.review(admin, identifier, review(), AT)
    later = NOW + timedelta(minutes=30)
    with pytest.raises(ControlError, match="new_evidence"):
        service.review(admin, identifier, review(version=1), iso(later))
    fresh = review(version=1, at=later)
    with pytest.raises(ControlError, match="new_evidence"):
        service.review(admin, identifier, fresh, iso(later))
    fresh["evidence"]["notes"] = "Another controlled confirmation at a new time"
    result = service.review(admin, identifier, fresh, iso(later))
    data = service.private_detail(admin, result["incident_id"], iso(later))
    assert data["public"]["valid_until"] == iso(later + timedelta(hours=1))
    assert len(inbox(store, token, later)["alerts"]) == 1
    assert len(data["evidence"]) == 2


def test_attention_is_separate_and_resolution_only_goes_to_previous_recipients(store):
    service, admin, control = setup(store)
    token = subscribe(store)
    silent = subscribe(store, updates=False)
    identifier = approved_report(store, control, admin)
    result = service.review(admin, identifier, review(effect="road_closed"), AT)
    new = subscribe(store, at=NOW + timedelta(minutes=1))
    incident = result["incident_id"]
    service.attention(
        admin, incident, command(version=1, attention="in_progress", reason="Team assigned"), AT
    )
    assert service.private_detail(admin, incident, AT)["public"]["valid_until"] == iso(
        NOW + timedelta(hours=6)
    )
    service.attention(
        admin,
        incident,
        command(version=2, attention="resolved", reason="Human resolution recorded"),
        AT,
    )
    assert [a["original"]["kind"] for a in inbox(store, token)["alerts"]].count(
        "incident_resolved"
    ) == 1
    assert len(inbox(store, silent)["alerts"]) == 1
    assert inbox(store, new)["alerts"] == []
    resolved = service.private_detail(admin, incident, AT)["public"]
    assert resolved["attention"] == "resolved" and resolved["valid_until"] == iso(
        NOW + timedelta(hours=6)
    )


def test_content_withdrawal_redacts_history_cancels_claim_and_does_not_restore_on_approval(store):
    service, admin, control = setup(store)
    token = subscribe(store)
    identifier = approved_report(store, control, admin)
    result = service.review(admin, identifier, review(), AT)
    outbox = NotificationOutbox(store)
    claim = outbox.claim(AT)
    assert claim
    control.decide(identifier, "withdrawn", "Content withdrawn by human", admin, AT, version=1)
    assert not outbox.complete_test(claim, AT)
    alert = inbox(store, token)["alerts"][0]
    assert alert["status"] == "withdrawn" and alert["zones"] == []
    assert "effect" not in alert["original"] and "evidence_at" not in alert["original"]
    assert len(service.private_detail(admin, result["incident_id"], AT)["events"]) == 2
    control.decide(identifier, "approved", "Reapproved content only", admin, AT, version=2)
    assert inbox(store, token)["alerts"][0]["status"] == "withdrawn"
    assert service.private_detail(admin, result["incident_id"], AT)["public"] is None


@pytest.mark.parametrize("change", ["permission", "coordination", "expiry", "subscription"])
def test_guards_and_outbox_revalidation(store, change):
    service, admin, control = setup(store)
    token = subscribe(store)
    identifier = approved_report(store, control, admin)
    service.review(admin, identifier, review(), AT)
    outbox = NotificationOutbox(store)
    claim = outbox.claim(AT)
    if change == "permission":
        service.grant(admin, admin, False, AT)
        with pytest.raises(ControlError, match="permission"):
            service.review(
                admin,
                identifier,
                review(version=1, at=NOW + timedelta(minutes=1), note="New"),
                iso(NOW + timedelta(minutes=1)),
            )
        # Revoking review permission does not falsify an already accepted record.
        assert outbox.complete_test(claim, AT)
    elif change == "coordination":
        service.coordination(admin, command(version=1, active=False, minutes=1), AT)
        assert not outbox.complete_test(claim, AT)
    elif change == "expiry":
        assert outbox.claim(iso(NOW + timedelta(hours=2))) is None
    else:
        current, _ = Installations(store).state([token], AT)
        Installations(store).replace([token], AT, current["version"], subscriptions=[])
        assert not outbox.complete_test(claim, AT)


def test_demonstration_incident_never_becomes_public_delivery(store):
    service, admin, control = setup(store)
    token = subscribe(store)
    identifier = approved_report(store, control, admin, mode="demonstration")
    service.review(admin, identifier, review(), AT)
    assert inbox(store, token)["alerts"] == [] and NotificationOutbox(store).claim(AT) is None


def test_concurrent_review_uses_version_and_atomic_event_outbox(store):
    service, admin, control = setup(store)
    token = subscribe(store)
    identifier = approved_report(store, control, admin)
    barrier = Barrier(2)

    def work(_):
        barrier.wait()
        try:
            return service.review(admin, identifier, review(), AT)
        except ControlError as error:
            return error.code

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(work, range(2)))
    assert sum(isinstance(r, dict) for r in results) == 1
    assert "incident_version_conflict" in results
    assert len(inbox(store, token)["alerts"]) == 1
    with service.control.transaction() as q:
        assert q("SELECT count(*) AS n FROM @notification_outbox").fetchone()["n"] == 1


def test_failure_during_message_rolls_back_review_and_command(store, monkeypatch):
    service, admin, control = setup(store)
    subscribe(store)
    identifier = approved_report(store, control, admin)
    monkeypatch.setattr(
        service, "_message", lambda *args: (_ for _ in ()).throw(RuntimeError("controlled crash"))
    )
    with pytest.raises(RuntimeError):
        service.review(admin, identifier, review(), AT)
    assert service.for_report(admin, identifier, AT)["incident"] is None
    with service.control.transaction() as q:
        assert q("SELECT count(*) AS n FROM @incident_reviews").fetchone()["n"] == 0


def test_http_permissions_csrf_public_projection_and_actor_is_not_supplied_by_client(settings):
    app = create_app(settings, clock=lambda: NOW)
    with TestClient(app) as client:
        service, admin, control = setup(app.state.store)
        identifier = approved_report(app.state.store, control, admin)
        assert (
            client.post(
                f"/api/v1/staff/reports/{identifier}/incident-review", json=review()
            ).status_code
            == 401
        )
        logged = client.post(
            "/api/v1/staff/login", json={"username": "admin", "password": PASSWORD}
        )
        headers = {"X-Vigia-CSRF": logged.json()["csrf_token"]}
        assert (
            client.post(
                f"/api/v1/staff/reports/{identifier}/incident-review", json=review()
            ).status_code
            == 403
        )
        response = client.post(
            f"/api/v1/staff/reports/{identifier}/incident-review",
            json={**review(), "actor": "gemini"},
            headers=headers,
        )
        assert response.status_code == 422
        response = client.post(
            f"/api/v1/staff/reports/{identifier}/incident-review", json=review(), headers=headers
        )
        assert response.status_code == 200, response.text
        incident = response.json()["incident_id"]
        public = client.get("/api/v1/incidents/" + incident).json()["incident"]
        assert public["attention"] == "pending" and public["validity"] == "current"
        listing = client.get("/api/v1/reports?data_mode=real").json()
        assert listing["reports"][0]["incident"]["incident_id"] == incident
        assert listing["coordination"]["active"]
        assert "PRIVATE" not in str(listing) and "evidence_notes" not in str(public)
        assert "reviewed_by" not in public
        assert client.get("/api/v1/incidents?cursor=unknown").status_code == 400
        assert client.get("/api/v1/incidents/coordination").json()["active"]
        assert (
            client.put(
                "/api/v1/staff/coordination", json=command(version=1, active=False, minutes=60)
            ).status_code
            == 403
        )
