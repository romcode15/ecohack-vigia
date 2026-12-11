"""Contrato de almacenamiento del backend (H09).

Los endpoints y la CLI dependen de esta interfaz, no de un motor concreto. SQLiteStore sirve para
desarrollo y pruebas; PostgresStore (Subfase B) es la base compartida, con las mismas pruebas de
paridad. Ningún endpoint debe contener SQL propio.
"""

from __future__ import annotations

from typing import Protocol, runtime_checkable

from .config import Settings
from .store import SQLiteStore


@runtime_checkable
class Storage(Protocol):
    def initialize(self) -> None:
        """Crea o actualiza el esquema. Rechaza una base de una versión posterior."""

    def import_risk(self, document: dict) -> str:
        """Guarda una instantánea válida. Un run_id repetido con otro contenido es un conflicto."""

    def latest_risk(self, mode: str, hazard: str, horizon: int, as_of: str) -> dict | None:
        """Última instantánea del modo con referencia <= as_of, con su hash comprobado."""

    def save_weather(self, metadata: dict, raw: bytes) -> str:
        """Conserva la respuesta original y sus metadatos; el hash declarado debe coincidir."""

    def weather_capture(self, capture_id: str) -> tuple[dict, bytes] | None:
        """Metadatos y bytes originales, con su hash comprobado."""

    def latest_weather_id(self, point_id: str, as_of: str) -> str | None:
        """Última captura de pronóstico del punto disponible en as_of."""

    def add_report(self, report: dict, *, received_at: str) -> dict:
        """Persiste un reporte con hora del servidor; la revisión queda pendiente."""

    def reports(
        self, mode: str, *, limit: int, cursor: str | None = None, hazard: str | None = None
    ) -> tuple[list[dict], str | None]:
        """Proyección pública paginada de un solo modo, sin descripciones privadas."""

    def counts(self) -> dict:
        """Conteos para /health y /api/v1/status, sin datos personales."""


class StorageNotAvailable(RuntimeError):
    """El entorno pide un almacenamiento que esta versión no puede abrir."""


def open_storage(settings: Settings) -> Storage:
    """Elige el almacenamiento según la configuración del entorno.

    Sin VIGIA_DATABASE_URL se usa SQLite en VIGIA_DB_PATH. Con la variable se usa PostgreSQL y, si
    falta el driver, no se cae en silencio a SQLite: un servidor compartido que escribiera en un
    archivo local perdería datos.
    """
    if settings.database_url is None:
        return SQLiteStore(settings.database)
    try:
        import psycopg  # noqa: F401
    except ModuleNotFoundError as error:
        raise StorageNotAvailable(
            "VIGIA_DATABASE_URL está definida, pero falta el driver PostgreSQL. Instálalo con "
            "npm.cmd run api:setup -- --group postgres."
        ) from error
    from .objects import LocalObjectStore
    from .postgres_store import PostgresStore

    if settings.object_backend == "supabase":
        from .remote_objects import SupabaseObjectStore

        objects = SupabaseObjectStore(
            settings.storage_url,
            settings.storage_bucket,
            settings.storage_key,
            allow_loopback=settings.runtime_target == "local",
        )
    else:
        objects = LocalObjectStore(settings.objects_path)
    return PostgresStore(settings.database_url, objects)
