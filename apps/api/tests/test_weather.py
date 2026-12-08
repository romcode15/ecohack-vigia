import hashlib
import shutil
from datetime import timedelta

import httpx
import pytest

from vigia_api.config import REPO_ROOT
from vigia_api.timeutil import instant, load_json
from vigia_api.weather import (
    WeatherError,
    capture_view,
    fetch_weather,
    get_point,
    import_weather_evidence,
    make_capture,
    rainfall_window,
)

EVIDENCE = REPO_ROOT / "data/evidence/open-meteo/2026-12-06T22-40-41-364Z"


def capture(raw):
    return make_capture(
        raw=raw,
        point=get_point("alluriquin-anchor"),
        nature="forecast",
        source_url="https://api.open-meteo.com/v1/forecast",
        retrieved_at="2026-12-06T22:40:41.890Z",
        reference_time="2026-12-06T22:00:00Z",
    )


def test_python_windows_match_saved_javascript_evidence(store):
    records = import_weather_evidence(store, EVIDENCE)
    summary = load_json((EVIDENCE / "summary.json").read_bytes())
    assert store.counts()["weather_captures"] == 3
    for record, original in zip(records, summary["results"], strict=True):
        for name, window in original["windows"].items():
            if name != "reference_time":
                assert record["windows"][name] == window
        stored, raw = store.weather_capture(record["capture_id"])
        assert stored == record
        assert hashlib.sha256(raw).hexdigest() == original["sha256"]
    import_weather_evidence(store, EVIDENCE)
    assert store.counts()["weather_captures"] == 3


def test_corrupt_evidence_imports_no_records(store, tmp_path):
    directory = tmp_path / "evidence"
    shutil.copytree(EVIDENCE, directory)
    (directory / "historical-antecedent.response.txt").write_bytes(b"{}")
    with pytest.raises(WeatherError, match="hash"):
        import_weather_evidence(store, directory)
    assert store.counts()["weather_captures"] == 0


@pytest.mark.parametrize("values,expected", [([99, 1, 2], 3), ([99, 1, None], None)])
def test_window_uses_end_hour_without_zero_filling(values, expected):
    body = {
        "utc_offset_seconds": 0,
        "hourly_units": {"precipitation": "mm"},
        "hourly": {
            "time": ["2026-12-06T10:00", "2026-12-06T11:00", "2026-12-06T12:00"],
            "precipitation": values,
        },
    }
    result = rainfall_window(body, "2026-12-06T10:00:00Z", "2026-12-06T12:00:00Z")
    assert result["total_mm"] == expected
    assert result["expected_samples"] == 2
    assert result["status"] == ("complete" if expected is not None else "incomplete")


def test_duplicates_and_partial_hours_are_rejected(current_raw):
    body = load_json(current_raw)
    body["hourly"]["time"][1] = body["hourly"]["time"][0]
    with pytest.raises(WeatherError, match="repetidas"):
        rainfall_window(body, "2026-12-06T10:00:00Z", "2026-12-06T12:00:00Z")
    with pytest.raises(WeatherError, match="alineada"):
        rainfall_window(load_json(current_raw), "2026-12-06T10:30:00Z", "2026-12-06T12:00:00Z")


def test_capture_retains_grid_offset_and_unknown_issue_time(current_raw):
    metadata = capture(current_raw)
    assert 9 < metadata["response_grid"]["distance_to_requested_point_km"] < 11
    assert metadata["source"]["issued_at"] is None
    assert metadata["source"]["availability_at_reference"] == "not_verified"
    assert metadata["source"]["nature"] == "forecast"
    assert metadata["windows"]["antecedent_72h"]["total_mm"] == 162.6


def test_freshness_expires_without_changing_original_dates(current_raw):
    metadata = capture(current_raw)
    reference = instant(metadata["reference_time"])
    assert (
        capture_view(metadata, now=reference + timedelta(minutes=60), max_age_minutes=120)[
            "freshness"
        ]["status"]
        == "fresh"
    )
    stale = capture_view(metadata, now=reference + timedelta(minutes=120), max_age_minutes=120)
    assert stale["freshness"]["status"] == "stale"
    assert stale["source"]["retrieved_at"] == metadata["source"]["retrieved_at"]
    assert (
        capture_view(metadata, now=reference, max_age_minutes=120)["freshness"]["status"]
        == "not_yet_available"
    )


def test_fetch_adapter_stores_real_response_shape_with_provenance(store, current_raw):
    def respond(request):
        assert request.url.params["models"] == "ecmwf_ifs"
        assert request.url.params["timezone"] == "GMT"
        return httpx.Response(200, content=current_raw)

    with httpx.Client(transport=httpx.MockTransport(respond)) as client:
        metadata, raw = fetch_weather(
            store, "alluriquin-anchor", client=client, now=instant("2026-12-06T22:40:41.890Z")
        )
    assert raw == current_raw
    assert store.weather_capture(metadata["capture_id"])[0] == metadata


def test_http_failure_does_not_create_a_capture(store):
    with httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(503))) as client:
        with pytest.raises(httpx.HTTPStatusError):
            fetch_weather(store, "alluriquin-anchor", client=client)
    assert store.counts()["weather_captures"] == 0
