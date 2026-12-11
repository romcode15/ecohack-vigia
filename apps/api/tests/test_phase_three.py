from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Event

import httpx
import pytest
from fastapi.testclient import TestClient

from vigia_api.config import Settings
from vigia_api.main import create_app
from vigia_api.refresh import latest, refresh
from vigia_api.timeutil import instant, iso


def test_failure_expiry_recovery_and_duplicate_via_api(tmp_path):
    db = tmp_path / "pilot.sqlite3"
    first = instant("2026-12-07T22:00:00Z")
    now = first

    def clock():
        return now

    def build():
        return iso(now), now.strftime("%Y%m%dT%H%M%S%fZ"), "test-capture"

    with TestClient(create_app(Settings(database=db), clock=clock)) as api:
        path = "/api/v1/pilot/latest-replay"
        assert api.get(path).status_code == 503
        previous = refresh(db, clock=clock, builder=build)
        assert api.get(path).json()["run"] == previous["run"]
        now = first + timedelta(hours=1)

        def outage():
            raise httpx.ConnectError("source offline")

        with pytest.raises(httpx.ConnectError):
            refresh(db, clock=clock, builder=outage)
        assert api.get(path).status_code == 503
        recovered = refresh(db, clock=clock, builder=build)
        assert api.get(path).json()["run"] == recovered["run"] != previous["run"]
        assert refresh(db, clock=clock, builder=outage)["status"] == "already_published"
        assert api.get("/api/v1/risk-cells?hazard=flood&horizon_hours=24").status_code == 503


def test_overlapping_workers_publish_only_once(tmp_path):
    db = tmp_path / "pilot.sqlite3"
    t = instant("2026-12-07T22:00:00Z")
    entered, release = Event(), Event()

    def build():
        entered.set()
        assert release.wait(10)
        return iso(t), "one", "source"

    with ThreadPoolExecutor(max_workers=2) as pool:
        a = pool.submit(refresh, db, clock=lambda: t, builder=build)
        assert entered.wait(10)
        b = pool.submit(refresh, db, clock=lambda: t, builder=build)
        assert latest(db, t) is None
        release.set()
        assert [a.result()["status"], b.result()["status"]] == ["published", "already_published"]


def test_study_inputs_and_same_mask_comparison_from_saved_sources(reference_inputs):
    pytest.importorskip("pyflwdir", exc_type=ModuleNotFoundError)
    from vigia_api.config import REPO_ROOT
    from vigia_api.historical_case import PLAN, case_design, case_inputs, comparison
    from vigia_api.preventive import REPLAYS
    from vigia_api.timeutil import load_json

    case = REPO_ROOT / reference_inputs["historical_capture"]
    plan = load_json(PLAN.read_bytes())
    rules = case_design(plan)
    assert rules["valid_hours"] == 1
    assert case_inputs(case, plan) == load_json((case / "inputs.json").read_bytes())
    results = comparison(REPLAYS / reference_inputs["historical_run"], rules)
    assert len(results) == 4
    assert results == load_json((case / "comparison.json").read_bytes())["comparison"]
    for row in results.values():
        area = row["eligible_km2_hours"]
        assert sum(v for k, v in area.items() if k.startswith("rain_")) == pytest.approx(
            sum(v for k, v in area.items() if k.startswith("vigia_"))
        )
        assert row["hits"] is None and row["lead_time_hours"] is None
