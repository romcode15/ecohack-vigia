"""Aplicación explícita de migraciones PostgreSQL (H09).

La API no migra al arrancar: un despliegue nuevo no debe cambiar el esquema por su cuenta. Las
migraciones se aplican con `npm.cmd run api:db:migrate` (con `-- --dry-run` para ver la lista).
"""

from __future__ import annotations

import re
from pathlib import Path

from .config import REPO_ROOT

MIGRATIONS = REPO_ROOT / "apps/api/migrations/postgres"
if not MIGRATIONS.is_dir():
    MIGRATIONS = REPO_ROOT / "migrations/postgres"
_NAME = re.compile(r"(\d{4})_[a-z0-9_]+\.sql")


def available() -> list[tuple[str, Path]]:
    if not MIGRATIONS.is_dir():
        raise ValueError("Faltan los archivos de migración del paquete de ejecución.")
    found = []
    for path in sorted(MIGRATIONS.glob("*.sql")):
        match = _NAME.fullmatch(path.name)
        if not match:
            raise ValueError(f"Nombre de migración no válido: {path.name}")
        found.append((match.group(1), path))
    return found


def applied(connection) -> list[str]:
    exists = connection.execute("SELECT to_regclass('vigia.schema_migrations')").fetchone()[0]
    if exists is None:
        return []
    return [row[0] for row in connection.execute("SELECT version FROM vigia.schema_migrations")]


def pending(connection) -> list[tuple[str, Path]]:
    done = set(applied(connection))
    known = {version for version, _ in available()}
    unknown = sorted(done - known)
    if unknown:
        raise ValueError(
            "La base tiene migraciones que este código no conoce: " + ", ".join(unknown)
        )
    return [(version, path) for version, path in available() if version not in done]


def migrate(url: str, *, dry_run: bool = False) -> dict:
    import psycopg

    with psycopg.connect(url, autocommit=True) as connection:
        todo = pending(connection)
        if not dry_run:
            for _, path in todo:
                # Cada archivo trae su BEGIN/COMMIT: se aplica entero o nada.
                connection.execute(path.read_text(encoding="utf-8"))
        return {
            "dry_run": dry_run,
            "pending" if dry_run else "applied": [version for version, _ in todo],
            "current": applied(connection),
        }
