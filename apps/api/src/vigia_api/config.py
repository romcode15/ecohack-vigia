from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[4]


@dataclass(frozen=True)
class Settings:
    database: Path = REPO_ROOT / "data/runtime/vigia.sqlite3"
    risk_mode: str = "operational"
    allowed_origins: tuple[str, ...] = ("http://localhost:8081", "http://127.0.0.1:8081")
    weather_max_age_minutes: int = 120  # Provisional data freshness, not an alert threshold.
    # PostgreSQL compartido (H09). Contiene credenciales: fuera de repr, logs y mensajes de error.
    database_url: str | None = field(default=None, repr=False)
    # Originales (respuestas meteorológicas) cuando se usa PostgreSQL; local hasta la Subfase C.
    objects_path: Path = REPO_ROOT / "data/runtime/objects"
    channel: str = "interno"

    def __post_init__(self) -> None:
        if self.channel not in {"interno", "publico"}:
            raise ValueError("VIGIA_CHANNEL debe ser interno o publico.")
        if self.channel == "publico" and self.risk_mode == "demo":
            raise ValueError("El canal público no permite un motor de demostración.")
        if self.risk_mode not in {"demo", "operational"}:
            raise ValueError("VIGIA_RISK_MODE debe ser demo u operational.")
        if self.weather_max_age_minutes <= 0:
            raise ValueError("La antigüedad máxima de meteorología debe ser positiva.")
        if any(not origin.startswith(("http://", "https://")) for origin in self.allowed_origins):
            raise ValueError("Los orígenes CORS deben ser direcciones HTTP o HTTPS explícitas.")
        if self.database_url is not None and not self.database_url.startswith(
            ("postgresql://", "postgres://")
        ):
            # No se repite el valor: podría incluir una contraseña.
            raise ValueError("VIGIA_DATABASE_URL debe ser una cadena de conexión PostgreSQL.")

    @classmethod
    def from_env(cls) -> Settings:
        mode = os.environ.get("VIGIA_RISK_MODE", "operational")
        default_db = (
            "data/runtime/vigia-demo.sqlite3" if mode == "demo" else "data/runtime/vigia.sqlite3"
        )
        path = Path(os.environ.get("VIGIA_DB_PATH", default_db))
        if not path.is_absolute():
            path = REPO_ROOT / path
        origins = os.environ.get("VIGIA_DEV_ORIGINS")
        return cls(
            database=path,
            risk_mode=mode,
            allowed_origins=tuple(item.strip() for item in origins.split(",") if item.strip())
            if origins is not None
            else cls.allowed_origins,
            weather_max_age_minutes=int(os.environ.get("VIGIA_WEATHER_MAX_AGE_MINUTES", "120")),
            database_url=os.environ.get("VIGIA_DATABASE_URL") or None,
            objects_path=resolve(os.environ.get("VIGIA_OBJECTS_PATH", "data/runtime/objects")),
            channel=os.environ.get("VIGIA_CHANNEL", "interno"),
        )


def resolve(value: str) -> Path:
    path = Path(value)
    return path if path.is_absolute() else REPO_ROOT / path
