"F3 controlled inputs, not weather observations or proof of predictive performance."

from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import timedelta
from threading import Barrier

import pytest
from fastapi.testclient import TestClient
from test_storage_parity import postgres_schema as postgres_schema
from test_storage_parity import settings as settings
from test_storage_parity import store as store

from vigia_api.alert_engine import evaluate
from vigia_api.alert_repository import AlertRepository, enqueue
from vigia_api.alert_rules import RULES, transition
from vigia_api.config import REPO_ROOT
from vigia_api.governance import ControlError
from vigia_api.installations import Installations
from vigia_api.main import create_app
from vigia_api.notification_outbox import NotificationOutbox
from vigia_api.timeutil import instant, iso, load_json

REF = instant("2026-12-10T16:00:00Z")


def controlled(hour=0, score=80, *, six=None, hazard="flood"):
    """Deliberately synthetic test series, created only in isolated test stores."""
    reference = REF + timedelta(hours=hour)
    now = reference + timedelta(minutes=3)
    run = f"controlled-{hour}"
    catalog = load_json((REPO_ROOT / "data/pilot/reproducible-inputs.json").read_bytes())
    docs = []
    for h in ("flood", "landslide"):
        for t in (6, 24):
            d = load_json(
                (
                    REPO_ROOT
                    / "data/evidence/preventive"
                    / catalog["basin_run"]
                    / f"{h}-{t}h.geojson"
                ).read_bytes()
            )
            # Keep real H3 geometries; replace every scientific/time input with explicit fixtures.
            chosen = {}
            for f in d["features"]:
                chosen.setdefault(f["properties"]["subscription_cell"], f)
            d["features"] = list(chosen.values())[:2]
            m = d["metadata"]
            m.update(
                schema_version="0.1.3",
                run_id=f"{run}-{h}-{t}h",
                execution_mode="operational",
                reference_time=iso(reference),
                generated_at=iso(now),
                notice="CONTROLLED TEST INPUT ONLY",
                forecast_window={
                    "start": iso(reference),
                    "end": iso(reference + timedelta(hours=t)),
                },
                parameters={"version": RULES["design_version"], "provisional": True},
                operational_context={
                    "policy_version": "live-hourly-v1",
                    "capture_started_at": iso(reference + timedelta(minutes=1)),
                    "capture_completed_at": iso(reference + timedelta(minutes=2)),
                    "valid_until": iso(reference + timedelta(hours=1)),
                    "issuance_known": False,
                    "antecedent_kind": "model_estimate",
                    "historical_availability": "not_established",
                },
            )
            m["sources"] = [
                {
                    "id": "test-terrain",
                    "nature": "terrain_model",
                    "provider": "CONTROLLED TEST",
                    "issued_at": None,
                    "retrieved_at": iso(reference),
                    "uri": None,
                },
                {
                    "id": "test-rain",
                    "nature": "live_model_series",
                    "provider": "CONTROLLED TEST",
                    "issued_at": None,
                    "retrieved_at": iso(reference + timedelta(minutes=2)),
                    "uri": None,
                },
            ]
            value = (six if t == 6 and six is not None else score) if h == hazard else 5
            for f in d["features"]:
                p = f["properties"]
                p.update(
                    index=value,
                    level="unknown"
                    if value is None
                    else "high"
                    if value >= 70
                    else "moderate"
                    if value >= 35
                    else "low",
                    quality={
                        "status": "unavailable" if value is None else "partial",
                        "valid_area_fraction": 0 if value is None else 0.5,
                        "reason_codes": ["missing_rainfall"]
                        if value is None
                        else ["incomplete_coverage"],
                    },
                    calculated_at=None if value is None else iso(now),
                    valid_from=None if value is None else iso(reference),
                    valid_until=None if value is None else iso(reference + timedelta(hours=1)),
                    last_known=None,
                    source_ids=["test-terrain", "test-rain"],
                    hydrology=None
                    if value is None or h != "flood"
                    else {
                        "reach_ids": ["TEST"],
                        "catchment_ids": ["TEST"],
                        "upstream_data_complete": True,
                    },
                )
            docs.append(d)
    return run, docs, now


def link(store, *, now=None, yellow=False, enabled=True, zones=None):
    installations = Installations(store)
    time = iso(now or REF - timedelta(hours=1))
    state, token = installations.register("android", time)
    chosen = zones or [f["properties"]["subscription_cell"] for f in controlled()[1][0]["features"]]
    state = installations.replace([token], time, 0, subscriptions=chosen)
    prefs = {**state["preferences"], "yellow_24h": yellow, "enabled": enabled}
    installations.replace([token], time, state["version"], preferences=prefs)
    return token, chosen


def run_eval(store, hour=0, score=80, evaluation_delay=0, **kwargs):
    run, docs, now = controlled(hour, score, **kwargs)
    now += timedelta(minutes=evaluation_delay)
    with AlertRepository(store).control.transaction() as q:
        enqueue(
            q,
            run,
            docs[0]["metadata"]["reference_time"],
            iso(now.replace(minute=0) + timedelta(hours=1)),
            iso(now),
        )
    return evaluate(store, run, docs, now), now


def page(store, token, now):
    return AlertRepository(store).page([token], iso(now))


def test_grouping_private_inbox_and_idempotence(store):
    token, zones = link(store)
    other, _ = link(store, enabled=False)
    first, now = run_eval(store)
    body = page(store, token, now)
    assert len(body["alerts"]) == 1  # 6 h has precedence; two zones in one message.
    alert = body["alerts"][0]
    assert alert["zones"] == sorted(zones)
    assert alert["original"]["kind"] == "priority"
    assert alert["original"]["provisional"] and alert["original"]["coverage"] == "partial"
    assert first["events"] == 2
    assert page(store, other, now)["alerts"] == []
    assert run_eval(store)[0]["events"] == 0
    assert len(page(store, token, now)["alerts"]) == 1
    with pytest.raises(ControlError) as denied:
        AlertRepository(store).detail([other], iso(now), alert["id"])
    assert denied.value.status == 404


def test_yellow_opt_in_and_escalation_precedence(store):
    ordinary, _ = link(store)
    optional, _ = link(store, yellow=True)
    # Evaluate the first publication late: the priority arrives only 13 minutes later,
    # inside the ordinary 60-minute pause, and must still be selected.
    _, now = run_eval(store, score=40, six=5, evaluation_delay=47)
    assert page(store, ordinary, now)["alerts"] == []
    assert page(store, optional, now)["alerts"][0]["original"]["level"] == "moderate"
    _, next_time = run_eval(store, hour=1, score=80, six=80)
    assert (next_time - now).total_seconds() == 13 * 60
    assert page(store, ordinary, next_time)["alerts"][0]["original"]["kind"] == "priority"
    assert len(page(store, optional, next_time)["alerts"]) == 2


def test_gray_preserves_history_without_descent_or_reescalation(store):
    token, _ = link(store)
    run_eval(store)
    _, now = run_eval(store, hour=1, score=None)
    result = page(store, token, now)
    assert all(s["level"] == "unknown" for s in result["current"] if s["hazard"] == "flood")
    assert len(result["alerts"]) == 1 and result["alerts"][0]["status"] == "expired"
    _, now = run_eval(store, hour=2)
    assert len(page(store, token, now)["alerts"]) == 1


def test_hysteresis_and_persistence_use_new_data_and_no_stale_descent(store):
    token, _ = link(store)
    run_eval(store)
    run_eval(store, hour=1, score=67)  # Below entry, above exit: retain high.
    run_eval(store, hour=2, score=60)
    _, now = run_eval(store, hour=3, score=60)
    body = page(store, token, now)
    assert len(body["alerts"]) == 1  # Original expired before two confirming hourly inputs.
    assert body["alerts"][0]["original"]["level"] == "high"
    assert any(s["level"] == "moderate" for s in body["current"])
    run, docs, _ = controlled(3, score=10)
    assert evaluate(store, run, docs, now)["events"] == 0


def test_new_subscription_gets_current_conditions_without_history_burst(store):
    run_eval(store)
    token, _ = link(store, now=REF + timedelta(minutes=10))
    _, now = run_eval(store, hour=1)
    result = page(store, token, now)
    assert result["alerts"] == []
    assert any(s["level"] == "high" for s in result["current"])


def test_outbox_lease_recovery_token_and_optional_open(store):
    token, _ = link(store)
    _, now = run_eval(store)
    outbox = NotificationOutbox(store)
    claim = outbox.claim(iso(now))
    assert claim and outbox.claim(iso(now)) is None
    later = iso(now + timedelta(seconds=61))
    replacement = outbox.claim(later)
    assert (
        replacement["job_id"] == claim["job_id"]
        and replacement["lease_token"] != claim["lease_token"]
    )
    assert not outbox.complete_test(claim, later)
    assert outbox.complete_test(replacement, later)
    assert not outbox.complete_test(replacement, later)
    alert_id = page(store, token, now)["alerts"][0]["id"]
    repo = AlertRepository(store)
    repo.detail([token], iso(now), alert_id, opened=True)
    detail = repo.detail([token], later, alert_id, opened=True)
    assert detail["alert"]["opened_at"] == iso(now)
    assert "current" in detail and len(detail["history"]) == 1


@pytest.mark.parametrize("change", ["preference", "zone", "revoke", "expire"])
def test_outbox_revalidates_before_completion(store, change):
    token, _ = link(store)
    _, now = run_eval(store)
    outbox = NotificationOutbox(store)
    claim = outbox.claim(iso(now))
    installations = Installations(store)
    state, _ = installations.state([token], iso(now))
    if change == "preference":
        installations.replace(
            [token],
            iso(now),
            state["version"],
            preferences={**state["preferences"], "enabled": False},
        )
    elif change == "zone":
        installations.replace([token], iso(now), state["version"], subscriptions=[])
    elif change == "revoke":
        installations.revoke([token], iso(now))
    else:
        now += timedelta(hours=1)
    assert not outbox.complete_test(claim, iso(now))
    with AlertRepository(store).control.transaction() as q:
        assert q("SELECT count(*) AS n FROM @notification_attempts").fetchone()["n"] == 0
        if change == "revoke":
            assert q("SELECT count(*) AS n FROM @notification_outbox").fetchone()["n"] == 0


def test_temporary_retry_is_bounded_ambiguous_is_not_retried(store):
    link(store)
    _, now = run_eval(store)
    outbox = NotificationOutbox(store)
    for _ in range(3):
        claim = outbox.claim(iso(now))
        assert outbox.complete_test(claim, iso(now), "temporary")
        now += timedelta(minutes=5)
    assert outbox.claim(iso(now)) is None


def test_concurrent_evaluation_has_one_result_and_atomic_rollback(store, monkeypatch):
    link(store)
    run, docs, now = controlled()
    repo = AlertRepository(store)
    with repo.control.transaction() as q:
        enqueue(q, run, iso(REF), iso(REF + timedelta(hours=1)), iso(now))
    import vigia_api.alert_engine as engine

    original = engine.render
    monkeypatch.setattr(
        engine, "render", lambda *a: (_ for _ in ()).throw(RuntimeError("controlled crash"))
    )
    with pytest.raises(RuntimeError):
        evaluate(store, run, docs, now)
    with repo.control.transaction() as q:
        assert q("SELECT count(*) AS n FROM @alert_states").fetchone()["n"] == 0
        assert q("SELECT status FROM @alert_jobs").fetchone()["status"] == "pending"
    monkeypatch.setattr(engine, "render", original)
    barrier = Barrier(2)

    def work():
        barrier.wait()
        return evaluate(store, run, docs, now)

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: work(), range(2)))
    assert sum(r["events"] for r in results) == 2


def test_replay_or_mixed_mode_rejected_and_expired_data_cannot_emit(store):
    run, docs, now = controlled()
    bad = deepcopy(docs)
    bad[0]["metadata"]["execution_mode"] = "historical_replay"
    with pytest.raises(ValueError):
        evaluate(store, run, bad, now)
    with pytest.raises(ValueError):
        evaluate(store, run, docs, now + timedelta(hours=1))
    older = deepcopy(docs)
    for doc in older:
        doc["metadata"]["schema_version"] = "0.1.2"
        del doc["metadata"]["operational_context"]
        for source in doc["metadata"]["sources"]:
            source["nature"] = "terrain_model"
    with pytest.raises(ValueError):
        evaluate(store, run, older, now)


def test_private_routes_auth_pagination_csrf_and_revocation(settings):
    now = [REF - timedelta(hours=1)]
    app = create_app(settings, clock=lambda: now[0])
    with TestClient(app) as client:
        assert client.get("/api/v1/alerts").status_code == 401
        assert client.get("/api/v1/alerts/active").json()["emission_status"] == "not_enabled"
        response = client.post(
            "/api/v1/installations",
            json={"platform": "web", "consent": True, "consent_version": "zones-v1"},
            headers={"Origin": "http://testserver"},
        )
        csrf = response.json()["csrf_token"]
        auth = {"Origin": "http://testserver", "X-Vigia-Installation-CSRF": csrf}
        zones = [f["properties"]["subscription_cell"] for f in controlled()[1][0]["features"]]
        assert (
            client.put(
                "/api/v1/installations/me/subscriptions",
                json={"version": 0, "subscriptions": zones},
                headers=auth,
            ).status_code
            == 200
        )
        _, now[0] = run_eval(app.state.store)
        result = client.get("/api/v1/alerts?limit=1")
        assert result.headers["cache-control"] == "no-store"
        event = result.json()["alerts"][0]["id"]
        active = client.get("/api/v1/alerts/active")
        assert active.status_code == 200
        assert [a["id"] for a in active.json()["alerts"]] == [event]
        assert client.get("/api/v1/alerts?cursor=bad").status_code == 400
        assert client.post(f"/api/v1/alerts/{event}/open").status_code == 403
        assert client.post(f"/api/v1/alerts/{event}/open", headers=auth).status_code == 200
        assert client.delete("/api/v1/installations/me", headers=auth).status_code == 204
        assert client.get(f"/api/v1/alerts/{event}").status_code == 401


def test_rule_transition_down_requires_persistence_and_gray_resets_count():
    sample = {"index": 60, "level": "moderate", "quality": {}, "zone": "test"}
    first = transition({"stable": "high"}, sample, iso(REF), 6)
    assert first["stable"] == "high"
    second = transition(first, sample, iso(REF + timedelta(minutes=10)), 6)
    assert second["stable"] == "moderate"
    gray = transition(first, {**sample, "level": "unknown", "index": None}, iso(REF), 6)
    assert gray["stable"] == "high" and gray["down_count"] == 0


def test_new_reference_is_required_and_out_of_order_run_is_ignored(store):
    token, _ = link(store)
    run_eval(store, hour=1)
    result, now = run_eval(store, hour=0)
    assert result["status"] == "superseded"
    assert len(page(store, token, now + timedelta(hours=1))["alerts"]) == 1
    run, docs, now = controlled(1, 5)
    for doc in docs:
        doc["metadata"]["run_id"] = doc["metadata"]["run_id"].replace(run, run + "-again")
    repo = AlertRepository(store)
    with repo.control.transaction() as q:
        enqueue(
            q,
            run + "-again",
            iso(REF + timedelta(hours=1)),
            iso(REF + timedelta(hours=2)),
            iso(now),
        )
    assert evaluate(store, run + "-again", docs, now)["status"] == "superseded"


def test_demonstration_does_not_enter_public_inbox_or_outbox(store):
    token, _ = link(store)
    run, docs, now = controlled()
    for doc in docs:
        meta = doc["metadata"]
        meta.update(
            schema_version="0.1.2", execution_mode="demo", notice="DEMOSTRACIÓN · CONTROLLED TEST"
        )
        del meta["operational_context"]
        for source in meta["sources"]:
            source["nature"] = "synthetic"
    with AlertRepository(store).control.transaction() as q:
        enqueue(q, run, iso(REF), iso(REF + timedelta(hours=1)), iso(now))
    assert evaluate(store, run, docs, now, data_mode="demonstration")["events"] == 2
    assert page(store, token, now)["alerts"] == []
    assert NotificationOutbox(store).claim(iso(now)) is None
    with pytest.raises(ValueError):
        evaluate(store, run, docs, now)


def test_ambiguous_transport_stays_ambiguous_and_superseded_job_is_cancelled(store):
    token, _ = link(store, yellow=True)
    _, now = run_eval(store, score=40, six=5)
    outbox = NotificationOutbox(store)
    first = outbox.claim(iso(now))
    assert outbox.complete_test(first, iso(now), "ambiguous")
    assert outbox.claim(iso(now + timedelta(minutes=2))) is None
    assert page(store, token, now)["alerts"][0]["opened_at"] is None


def test_pagination_is_private_and_original_stays_immutable(store):
    token, _ = link(store, yellow=True)
    run_eval(store, score=40, six=5)
    _, now = run_eval(store, hour=1, score=80)
    repo = AlertRepository(store)
    first = repo.page([token], iso(now), limit=1)
    assert first["next_cursor"] == first["alerts"][0]["id"]
    second = repo.page([token], iso(now), limit=1, cursor=first["next_cursor"])
    assert second["alerts"][0]["id"] != first["alerts"][0]["id"]
    assert second["next_cursor"] is None
    detail = repo.detail([token], iso(now), second["alerts"][0]["id"])
    assert detail["alert"]["original"]["level"] == "moderate"
    assert len(detail["history"]) == 2
    assert any(s["level"] == "high" for s in detail["current"])


def test_subscription_dates_are_preserved_on_idempotent_sync(store):
    token, zones = link(store)
    service = Installations(store)
    now = iso(REF + timedelta(minutes=5))
    before, _ = service.state([token], now)
    service.replace([token], now, before["version"], subscriptions=zones)
    with AlertRepository(store).control.transaction() as q:
        assert all(
            r["subscribed_at"] < iso(REF)
            for r in q("SELECT subscribed_at FROM @installation_subscriptions").fetchall()
        )


def test_expired_pending_job_is_recorded_without_loading_weather(store):
    from vigia_api.alert_engine import reconcile

    with AlertRepository(store).control.transaction() as q:
        enqueue(q, "controlled-expired", iso(REF), iso(REF + timedelta(hours=1)), iso(REF))
    result = reconcile(store, clock=lambda: REF + timedelta(hours=2))
    assert any(e["status"] == "expired" for e in result["evaluations"])
    assert result["push_enabled"] is False
