from __future__ import annotations

import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

# A restored runtime has its own data tree; it must never resolve back to a developer checkout.
REPO_ROOT = (
    Path(os.environ["VIGIA_DATA_ROOT"]).resolve()
    if os.environ.get("VIGIA_DATA_ROOT")
    else next(
        (
            parent
            for parent in Path(__file__).resolve().parents
            if (parent / "contracts/risk-cells.schema.json").is_file()
        ),
        Path.cwd(),
    )
)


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
    runtime_target: str = "local"
    object_backend: str = "local"
    storage_url: str | None = field(default=None, repr=False)
    storage_bucket: str | None = None
    storage_key: str | None = field(default=None, repr=False)
    code_revision: str | None = None

    def __post_init__(self) -> None:
        if self.runtime_target not in {"local", "remote"}:
            raise ValueError("VIGIA_RUNTIME_TARGET debe ser local o remote.")
        if self.object_backend not in {"local", "supabase"}:
            raise ValueError("VIGIA_OBJECT_BACKEND debe ser local o supabase.")
        if self.object_backend == "supabase" and not all(
            (self.database_url, self.storage_url, self.storage_bucket, self.storage_key)
        ):
            raise ValueError("El almacén externo requiere PostgreSQL, URL, bucket y clave privada.")
        if self.object_backend == "supabase":
            from .remote_objects import SupabaseObjectStore

            SupabaseObjectStore(
                self.storage_url,
                self.storage_bucket,
                self.storage_key,
                allow_loopback=self.runtime_target == "local",
            )
        if self.runtime_target == "remote":
            if not self.database_url or self.object_backend != "supabase":
                raise ValueError(
                    "El modo remoto requiere PostgreSQL y objetos externos; no usa SQLite."
                )
            if self.channel != "publico" or self.risk_mode != "operational":
                raise ValueError("El modo remoto requiere canal público y riesgo operational.")
            if not self.allowed_origins or any(
                not origin.startswith("https://") for origin in self.allowed_origins
            ):
                raise ValueError("El modo remoto exige orígenes HTTPS explícitos.")
            for origin in self.allowed_origins:
                parsed = urlsplit(origin)
                if (
                    not parsed.hostname
                    or parsed.username
                    or parsed.password
                    or parsed.path
                    or parsed.query
                    or parsed.fragment
                    or "*" in origin
                ):
                    raise ValueError("Los orígenes remotos deben ser HTTPS exactos, sin rutas.")
            if not re.fullmatch(r"[a-f0-9]{40}", self.code_revision or ""):
                raise ValueError("El modo remoto exige VIGIA_CODE_REVISION con el SHA del código.")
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
    def from_env(cls, *, component: str = "api") -> Settings:
        if component not in {"api", "worker"}:
            raise ValueError("Componente de ejecución no válido.")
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
            database_url=(
                os.environ.get("VIGIA_WORKER_DATABASE_URL") if component == "worker" else None
            )
            or os.environ.get("VIGIA_DATABASE_URL")
            or None,
            objects_path=resolve(os.environ.get("VIGIA_OBJECTS_PATH", "data/runtime/objects")),
            channel=os.environ.get("VIGIA_CHANNEL", "interno"),
            runtime_target=os.environ.get("VIGIA_RUNTIME_TARGET", "local"),
            object_backend=os.environ.get("VIGIA_OBJECT_BACKEND", "local"),
            storage_url=os.environ.get("VIGIA_STORAGE_URL") or None,
            storage_bucket=os.environ.get("VIGIA_STORAGE_BUCKET") or None,
            storage_key=os.environ.get("VIGIA_STORAGE_KEY") or None,
            code_revision=os.environ.get("VIGIA_CODE_REVISION") or None,
        )


def resolve(value: str) -> Path:
    path = Path(value)
    return path if path.is_absolute() else REPO_ROOT / path
