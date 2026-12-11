"""Permission revocation, queue pauses and fresh evidence after an expired first review."""

from datetime import timedelta

import pytest
from test_incidents import (
    AT,
    NOW,
    PASSWORD,
    approved_report,
    command,
    inbox,
    review,
    setup,
    subscribe,
)
from test_storage_parity import postgres_schema as postgres_schema
from test_storage_parity import settings as settings
from test_storage_parity import store as store

from vigia_api.governance import ControlError
from vigia_api.notification_outbox import NotificationOutbox
from vigia_api.timeutil import iso


def test_moderator_cannot_self_grant_and_disabled_staff_cannot_review(store):
    service, admin, control = setup(store)
    moderator = control.create_user("reviewer", PASSWORD, AT, actor=admin)["user_id"]
    identifier = approved_report(store, control, admin)
    with pytest.raises(ControlError, match="forbidden"):
        service.grant(moderator, moderator, True, AT)
    with pytest.raises(ControlError, match="permission_required"):
        service.review(moderator, identifier, review(), AT)
    with pytest.raises(ControlError, match="forbidden"):
        service.review("gemini", identifier, review(), AT)
    service.grant(admin, moderator, True, AT)
    control.set_active(moderator, False, admin, AT)
    with pytest.raises(ControlError, match="forbidden"):
        service.review(moderator, identifier, review(), AT)


def test_material_updates_delay_ordinary_message_but_overflow_bypasses_pause(store):
    service, admin, control = setup(store)
    subscribe(store)
    identifier = approved_report(store, control, admin)
    service.review(admin, identifier, review(effect="road_closed"), AT)
    later = NOW + timedelta(minutes=1)
    payload = review(version=1, at=later, effect="bridge_impassable", note="New bridge evidence")
    service.review(admin, identifier, payload, iso(later))
    outbox = NotificationOutbox(store)
    assert outbox.claim(iso(later)) is None
    later += timedelta(minutes=1)
    payload = review(version=2, at=later, effect="active_overflow", note="New overflow evidence")
    service.review(admin, identifier, payload, iso(later))
    assert outbox.claim(iso(later)) is not None


def test_coordination_retry_does_not_extend_window_and_inactive_resolution_is_in_app_only(store):
    service, admin, control = setup(store, coordinating=False)
    payload = command(version=0, active=True, minutes=1)
    original = service.coordination(admin, payload, AT)
    identifier = approved_report(store, control, admin)
    token = subscribe(store)
    result = service.review(admin, identifier, review(), AT)
    later = NOW + timedelta(minutes=2)
    repeated = service.coordination(admin, payload, iso(later))
    assert not repeated["active"] and repeated["active_until"] == original["active_until"]
    payload = command(version=1, attention="resolved", reason="Resolved outside review window")
    service.attention(admin, result["incident_id"], payload, iso(later))
    assert len(inbox(store, token, later)["alerts"]) == 1
    assert NotificationOutbox(store).claim(iso(later)) is None


def test_renewal_of_old_unnotified_evidence_can_create_first_current_notice(store):
    service, admin, control = setup(store)
    token = subscribe(store)
    identifier = approved_report(store, control, admin)
    service.review(admin, identifier, review(at=NOW - timedelta(hours=2)), AT)
    assert inbox(store, token)["alerts"] == []
    payload = review(version=1, at=NOW, note="New actual-time controlled evidence")
    service.review(admin, identifier, payload, AT)
    assert len(inbox(store, token)["alerts"]) == 1
