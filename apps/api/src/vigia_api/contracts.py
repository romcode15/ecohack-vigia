"""Python counterpart to lib/validate-risk-cells.mjs; one shared JSON Schema."""

from __future__ import annotations

import math
from datetime import datetime, timedelta
from typing import Any

import h3
from jsonschema import Draft202012Validator, FormatChecker

from .config import REPO_ROOT
from .timeutil import instant, load_json

RISK_SCHEMA = load_json((REPO_ROOT / "contracts/risk-cells.schema.json").read_bytes())
_validator = Draft202012Validator(RISK_SCHEMA, format_checker=FormatChecker())


class ContractError(ValueError):
    pass


def _require(condition: bool, message: str) -> None:
    if not condition:
        raise ContractError(message)


def _matches_boundary(ring: list, cell_id: str) -> bool:
    expected = [(lon, lat) for lat, lon in h3.cell_to_boundary(cell_id)]
    points = ring[:-1]
    return len(points) == len(expected) and any(
        all(
            all(
                math.isclose(a, b, rel_tol=0, abs_tol=1e-6)
                for a, b in zip(point, expected[(index + offset) % len(expected)], strict=True)
            )
            for index, point in enumerate(points)
        )
        for offset in range(len(expected))
    )


def validate_risk_cells(document: Any, *, as_of: datetime | None = None) -> dict:
    errors = list(_validator.iter_errors(document))
    if errors:
        raise ContractError(
            "; ".join(
                "/" + "/".join(map(str, error.absolute_path)) + ": " + error.message
                for error in errors[:10]
            )
        )
    meta = document["metadata"]
    reference = instant(meta["reference_time"])
    checked = as_of or reference
    if checked.tzinfo is None:
        raise ContractError("as_of requiere zona horaria.")
    generated = instant(meta["generated_at"])
    _require(
        instant(meta["forecast_window"]["start"]) == reference, "Inicio de ventana incorrecto."
    )
    forecast_end = instant(meta["forecast_window"]["end"])
    _require(
        forecast_end - reference == timedelta(hours=meta["horizon_hours"]),
        "La ventana no coincide con el horizonte.",
    )
    _require(generated >= reference, "La generación precede al instante de referencia.")
    sources = {}
    live = meta.get("operational_context")
    if live:
        start, completed, expires = (
            instant(live[key])
            for key in ("capture_started_at", "capture_completed_at", "valid_until")
        )
        _require(
            not (reference.minute or reference.second or reference.microsecond)
            and reference <= start <= completed <= generated < expires
            and expires == reference + timedelta(hours=1),
            "La captura operativa no pertenece a un ciclo horario vigente.",
        )
        _require(reference <= checked < expires, "La publicación operativa no está vigente.")
        if as_of is not None:
            _require(generated <= checked, "La publicación operativa aún no fue generada.")
    for source in meta["sources"]:
        _require(source["id"] not in sources, "Fuente duplicada.")
        sources[source["id"]] = source
        retrieved = instant(source["retrieved_at"])
        issued = instant(source["issued_at"]) if source["issued_at"] else None
        _require(retrieved <= generated, "Una fuente se recupera después de generar la colección.")
        _require(issued is None or issued <= retrieved, "La emisión sucede tras la recuperación.")
        if source["nature"] in {"forecast", "archived_forecast"}:
            _require(
                issued is not None and issued <= reference,
                "Un pronóstico requiere emisión no posterior a la referencia.",
            )
        _require(
            meta["execution_mode"] == "demo" or source["nature"] != "synthetic",
            "Una fuente sintética requiere modo demo.",
        )
        if live and source["nature"] == "live_model_series":
            _require(
                source["issued_at"] is None and retrieved == completed,
                "La captura de modelo conserva emisión desconocida y fin de recuperación.",
            )

    seen = set()
    for cell in document["features"]:
        cell_id, p = cell["id"], cell["properties"]
        _require(cell_id not in seen, "Celda repetida.")
        seen.add(cell_id)
        _require(h3.is_valid_cell(cell_id), "Identificador H3 inválido.")
        _require(
            h3.get_resolution(cell_id) == meta["h3_resolution"], "Resolución H3 inconsistente."
        )
        parent = p.get("subscription_cell")
        if parent:
            _require(h3.is_valid_cell(parent), "Celda de suscripción inválida.")
            parent_resolution = h3.get_resolution(parent)
            _require(
                parent_resolution < meta["h3_resolution"], "La suscripción debe ser más amplia."
            )
            _require(
                h3.cell_to_parent(cell_id, parent_resolution) == parent,
                "La suscripción debe ser una celda antecesora.",
            )
        ring = cell["geometry"]["coordinates"][0]
        _require(
            all(
                math.isclose(a, b, abs_tol=1e-6, rel_tol=0)
                for a, b in zip(ring[0], ring[-1], strict=True)
            ),
            "Anillo abierto.",
        )
        _require(
            _matches_boundary(ring, cell_id), "La geometría no corresponde al identificador H3."
        )
        _require(all(source_id in sources for source_id in p["source_ids"]), "Fuente no declarada.")
        if meta["hazard"] == "landslide":
            _require(p["hydrology"] is None, "La capa de ladera no atribuye tramos fluviales.")
        if p["level"] != "unknown":
            calculated = instant(p["calculated_at"])
            _require(calculated <= generated, "El cálculo sucede después de la generación.")
            _require(
                instant(p["valid_from"]) <= checked < instant(p["valid_until"]),
                "La estimación no está vigente.",
            )
            _require(instant(p["valid_until"]) <= forecast_end, "Vigencia fuera del horizonte.")
            if live:
                _require(
                    any(sources[s]["nature"] == "live_model_series" for s in p["source_ids"]),
                    "Una estimación operativa requiere su fuente de lluvia reciente.",
                )
                _require(
                    calculated == generated
                    and instant(p["valid_from"]) == reference
                    and instant(p["valid_until"]) == expires,
                    "La celda no respeta la vigencia operativa.",
                )
            _require(
                all(instant(sources[s]["retrieved_at"]) <= calculated for s in p["source_ids"]),
                "El cálculo precede a la recuperación de sus fuentes.",
            )
            _require(
                all(code == "incomplete_coverage" for code in p["quality"]["reason_codes"]),
                "Una limitación esencial sin resolver no produce un nivel actual.",
            )
            if meta["hazard"] == "flood":
                _require(
                    p["hydrology"] is not None and p["hydrology"]["upstream_data_complete"],
                    "Inundación requiere cuenca aportante completa.",
                )
        previous = p["last_known"]
        if previous:
            _require(
                p["level"] == "unknown" and "stale_rainfall" in p["quality"]["reason_codes"],
                "La estimación anterior solo es contexto vencido.",
            )
            _require(
                instant(previous["calculated_at"]) <= generated
                and instant(previous["valid_from"]) < instant(previous["valid_until"]) <= reference,
                "El intervalo anterior debe estar vencido.",
            )
    return document
