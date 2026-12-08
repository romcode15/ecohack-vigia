from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Any


def utc_now() -> datetime:
    return datetime.now(UTC)


def instant(value: str) -> datetime:
    if not isinstance(value, str):
        raise ValueError("La fecha debe ser texto ISO con zona horaria.")
    result = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if result.tzinfo is None:
        raise ValueError("La fecha requiere zona horaria.")
    return result.astimezone(UTC)


def iso(value: datetime) -> str:
    if value.tzinfo is None:
        raise ValueError("La fecha requiere zona horaria.")
    return value.astimezone(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def canonical(value: Any) -> str:
    return json.dumps(
        value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False
    )


def load_json(raw: bytes | str) -> Any:
    def reject_constant(value: str) -> None:
        raise ValueError("Constante no válida en JSON: " + value)

    return json.loads(raw, parse_constant=reject_constant)
