from __future__ import annotations

import hashlib
import math
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlsplit

import httpx

from .config import REPO_ROOT
from .storage import Storage
from .timeutil import canonical, instant, iso, load_json, utc_now

NATURES = {"forecast", "archived_forecast", "archived_forecast_stitched"}
OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
MODEL = "ecmwf_ifs"


class WeatherError(ValueError):
    pass


def points() -> list[dict]:
    return load_json((REPO_ROOT / "data/pilot/weather-points.json").read_bytes())["points"]


def get_point(point_id: str) -> dict:
    for point in points():
        if point["id"] == point_id:
            return point
    raise WeatherError("El punto no está en el catálogo de exploración.")


def _number(value) -> bool:
    return type(value) in {int, float} and math.isfinite(value)


def _series(body: dict) -> dict[datetime, float | None]:
    if (
        not isinstance(body, dict)
        or type(body.get("utc_offset_seconds")) is not int
        or body["utc_offset_seconds"] != 0
    ):
        raise WeatherError("Se requiere una respuesta de un punto con zona UTC.")
    if (
        not isinstance(body.get("hourly_units"), dict)
        or body["hourly_units"].get("precipitation") != "mm"
    ):
        raise WeatherError("La precipitación debe estar expresada en mm.")
    if not isinstance(body.get("hourly"), dict):
        raise WeatherError("Falta la serie horaria.")
    times = body["hourly"].get("time")
    values = body["hourly"].get("precipitation")
    if not isinstance(times, list) or not isinstance(values, list) or len(times) != len(values):
        raise WeatherError("Series horarias sin correspondencia.")
    result = {}
    for label, value in zip(times, values, strict=True):
        if not isinstance(label, str):
            raise WeatherError("Etiqueta temporal inválida.")
        try:
            time = datetime.fromisoformat(label.replace("Z", "+00:00"))
            # Open-Meteo omits the suffix when timezone=GMT; its UTC declaration is checked above.
            time = time.replace(tzinfo=UTC) if time.tzinfo is None else time.astimezone(UTC)
        except ValueError as error:
            raise WeatherError("Etiqueta temporal inválida.") from error
        if time.minute or time.second or time.microsecond or time in result:
            raise WeatherError("La serie contiene horas parciales o repetidas.")
        if value is not None and (not _number(value) or value < 0):
            raise WeatherError("La serie contiene precipitación inválida.")
        result[time] = value
    return result


def rainfall_window(body: dict, start: str, end: str) -> dict:
    first, last = instant(start), instant(end)
    if first >= last or any(t.minute or t.second or t.microsecond for t in (first, last)):
        raise WeatherError("La ventana debe estar alineada a horas completas.")
    by_time = _series(body)
    missing, usable, total = [], 0, 0.0
    time = first + timedelta(hours=1)
    while time <= last:
        value = by_time.get(time)
        if value is None:
            missing.append(iso(time))
        else:
            usable += 1
            total += value
        time += timedelta(hours=1)
    return {
        "period_start": iso(first),
        "period_end": iso(last),
        "status": "incomplete" if missing else "complete",
        "total_mm": None if missing else round(total, 6),
        "expected_samples": int((last - first).total_seconds() / 3600),
        "usable_samples": usable,
        "missing_timestamps": missing,
    }


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    a = (
        math.sin((p2 - p1) / 2) ** 2
        + math.cos(p1) * math.cos(p2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2
    )
    return round(6371.0088 * 2 * math.asin(math.sqrt(min(1, a))), 6)


def make_capture(
    *,
    raw: bytes,
    point: dict,
    nature: str,
    source_url: str,
    retrieved_at: str,
    reference_time: str,
    issued_at: str | None = None,
) -> dict:
    if nature not in NATURES:
        raise WeatherError("Naturaleza meteorológica no admitida.")
    reference, retrieved = instant(reference_time), instant(retrieved_at)
    if reference > retrieved or reference.minute or reference.second or reference.microsecond:
        raise WeatherError("La referencia debe ser una hora completa anterior a la recuperación.")
    if issued_at and instant(issued_at) > min(reference, retrieved):
        raise WeatherError("El pronóstico fue emitido después del instante reconstruido.")
    body = load_json(raw)
    _series(body)
    grid_lat, grid_lon = body.get("latitude"), body.get("longitude")
    if not (
        _number(grid_lat)
        and -90 <= grid_lat <= 90
        and _number(grid_lon)
        and -180 <= grid_lon <= 180
    ):
        raise WeatherError("Falta la posición válida de la cuadrícula devuelta.")
    windows = {}
    periods = {
        "antecedent_24h": (-24, 0),
        "antecedent_72h": (-72, 0),
        "forecast_6h": (0, 6),
        "forecast_24h": (0, 24),
    }
    for name, (start, end) in periods.items():
        windows[name] = rainfall_window(
            body, iso(reference + timedelta(hours=start)), iso(reference + timedelta(hours=end))
        )
    identity = {
        "point_id": point["id"],
        "nature": nature,
        "source_url": source_url,
        "retrieved_at": iso(retrieved),
        "reference_time": iso(reference),
        "sha256": hashlib.sha256(raw).hexdigest(),
        "model": MODEL,
        "issued_at": iso(instant(issued_at)) if issued_at else None,
    }
    return {
        "capture_id": "weather-" + hashlib.sha256(canonical(identity).encode()).hexdigest()[:24],
        "point": dict(point),
        "reference_time": iso(reference),
        "source": {
            "provider": "Open-Meteo",
            "nature": nature,
            "model": MODEL,
            "url": source_url,
            "retrieved_at": identity["retrieved_at"],
            "issued_at": identity["issued_at"],
            "sha256": identity["sha256"],
            "variable": "precipitation",
            "unit": "mm",
            "aggregation": "preceding_hour_sum",
            "availability_at_reference": "not_verified",
        },
        "response_grid": {
            "latitude": grid_lat,
            "longitude": grid_lon,
            "elevation_m": body.get("elevation"),
            "distance_to_requested_point_km": distance_km(
                point["latitude"], point["longitude"], grid_lat, grid_lon
            ),
        },
        "windows": windows,
        "limitations": [
            "Precipitación estimada por un modelo; no es medición de una estación.",
            "Precipitación total incluye lluvia, chubascos y equivalente de nieve.",
            "Un punto de exploración no representa la lluvia media de una cuenca.",
            "La recuperación no acredita la hora de emisión ni disponibilidad histórica.",
            "Compartir identificador de modelo no garantiza una versión física idéntica.",
            "Esta captura no calcula ni valida un índice preventivo.",
        ],
    }


def capture_view(metadata: dict, *, now: datetime, max_age_minutes: int) -> dict:
    # Re-evaluate freshness without rewriting the capture or re-dating its source.
    result = {**metadata}
    reference = instant(metadata["reference_time"])
    retrieved = instant(metadata["source"]["retrieved_at"])
    historical = metadata["source"]["nature"] != "forecast"
    age = max((now - reference).total_seconds(), (now - retrieved).total_seconds())
    result["freshness"] = {
        "status": "not_yet_available"
        if retrieved > now or reference > now
        else "historical"
        if historical
        else "stale"
        if age >= max_age_minutes * 60
        else "fresh",
        "checked_at": iso(now),
        "max_age_minutes": max_age_minutes,
        "parameter_provisional": True,
        "windows_complete": all(w["status"] == "complete" for w in metadata["windows"].values()),
    }
    return result


def fetch_weather(
    store: Storage,
    point_id: str,
    *,
    client: httpx.Client | None = None,
    now: datetime | None = None,
) -> tuple[dict, bytes]:
    point = get_point(point_id)
    started = now or utc_now()
    reference = started.replace(minute=0, second=0, microsecond=0)
    params = {
        "latitude": point["latitude"],
        "longitude": point["longitude"],
        "hourly": "precipitation",
        "models": MODEL,
        "timezone": "GMT",
        "past_hours": 73,
        "forecast_hours": 48,
    }

    def retrieve(active_client: httpx.Client):
        response = active_client.get(OPEN_METEO_URL, params=params)
        response.raise_for_status()
        if len(response.content) > 5_000_000:
            raise WeatherError("La respuesta meteorológica supera el tamaño esperado.")
        return response

    if client is None:
        with httpx.Client(
            timeout=30, follow_redirects=False, headers={"User-Agent": "Vigia-research/0.1"}
        ) as active:
            response = retrieve(active)
    else:
        response = retrieve(client)
    captured_at = now or utc_now()
    metadata = make_capture(
        raw=response.content,
        point=point,
        nature="forecast",
        source_url=str(response.url),
        retrieved_at=iso(captured_at),
        reference_time=iso(reference),
    )
    store.save_weather(metadata, response.content)
    return metadata, response.content


def import_weather_evidence(store: Storage, directory) -> list[dict]:
    summary = load_json((directory / "summary.json").read_bytes())
    point = get_point("alluriquin-anchor")
    if (summary["point"]["latitude"], summary["point"]["longitude"]) != (
        point["latitude"],
        point["longitude"],
    ) or summary["requested_model"] != MODEL:
        raise WeatherError("La evidencia pertenece a otro punto o modelo.")
    prepared = []
    for item in summary["results"]:
        if item["status"] != 200:
            raise WeatherError("La captura guardada no fue una consulta satisfactoria.")
        # A closed catalogue prevents using an evidence id as a filesystem path.
        if item["id"] not in {"current", "historical-run", "historical-antecedent"}:
            raise WeatherError("Identificador de evidencia no admitido.")
        raw = (directory / (item["id"] + ".response.txt")).read_bytes()
        if hashlib.sha256(raw).hexdigest() != item["sha256"]:
            raise WeatherError("El hash de la evidencia no coincide.")
        run = parse_qs(urlsplit(item["url"]).query).get("run", [None])[0]
        issued_at = run + "Z" if run else None
        metadata = make_capture(
            raw=raw,
            point=point,
            nature=item["nature"],
            source_url=item["url"],
            retrieved_at=item["retrieved_at"],
            reference_time=item["windows"]["reference_time"],
            issued_at=issued_at,
        )
        prepared.append((metadata, raw))
    # Validate all three files before importing any of them.
    for metadata, raw in prepared:
        store.save_weather(metadata, raw)
    return [metadata for metadata, _ in prepared]
