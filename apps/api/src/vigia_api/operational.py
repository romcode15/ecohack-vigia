"""Versioned freshness policy for live model captures, not meteorological issuance."""

from datetime import timedelta
from urllib.parse import parse_qs, urlsplit

from .timeutil import instant, iso

POLICY = "live-hourly-v1"
NATURE = "live_model_series"
NOTICE = (
    "Estimación preventiva con parámetros provisionales. Lluvia antecedente y futura de modelo, "
    "no mediciones locales. Emisión meteorológica desconocida; captura del ciclo actual. "
    "No garantiza que ocurra un evento ni demuestra disponibilidad en una fecha histórica."
)


def live_context(capture, generated):
    """Only newly captured Forecast API batches can enter the live publication path."""
    if not {"reference_time", "capture_started_at", "batches", "model"} <= capture.keys():
        raise ValueError(
            "La captura no registra procedencia operativa; conservar como reconstrucción."
        )
    if capture["model"] != "ecmwf_ifs":
        raise ValueError("Modelo operativo no admitido por esta política.")
    ref = instant(capture["reference_time"])
    start = instant(capture["capture_started_at"])
    batches = capture["batches"]
    if not batches or capture.get("product") != "open-meteo-forecast-api":
        raise ValueError("Se requiere una captura nueva de la API meteorológica operativa.")
    dates = [instant(b["retrieved_at"]) for b in batches]
    if (
        capture.get("issued_at") is not None
        or ref.minute
        or ref.second
        or ref.microsecond
        or not ref <= start <= min(dates) <= max(dates) <= generated < ref + timedelta(hours=1)
    ):
        raise ValueError("La captura operativa no pertenece a un ciclo horario vigente.")
    for batch in batches:
        url = urlsplit(batch["url"])
        params = parse_qs(url.query)
        if (
            url.scheme != "https"
            or url.netloc != "api.open-meteo.com"
            or url.path != "/v1/forecast"
            or params.get("models") != [capture["model"]]
            or params.get("hourly") != ["precipitation"]
            or params.get("timezone") != ["GMT"]
            or params.get("past_hours") != ["73"]
            or params.get("forecast_hours") != ["48"]
        ):
            raise ValueError("Producto o ventanas de captura operativa no admitidos.")
    return {
        "policy_version": POLICY,
        "capture_started_at": iso(start),
        "capture_completed_at": iso(max(dates)),
        "valid_until": iso(ref + timedelta(hours=1)),
        "issuance_known": False,
        "antecedent_kind": "model_estimate",
        "historical_availability": "not_established",
    }
