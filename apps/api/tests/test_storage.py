"""Contrato de almacenamiento y configuración por entorno (H09, Subfase A)."""

import re
import sys
from pathlib import Path

import pytest

from vigia_api.config import Settings
from vigia_api.main import create_app
from vigia_api.storage import Storage, StorageNotAvailable, open_storage
from vigia_api.store import SQLiteStore, Store

SECRET_URL = "postgresql://vigia_api:clave-de-prueba@db.example.invalid:6543/postgres"
MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations/postgres"


def test_sqlite_store_cumple_el_contrato(tmp_path):
    store = SQLiteStore(tmp_path / "v.sqlite3")
    assert isinstance(store, Storage)
    assert Store is SQLiteStore  # nombre anterior conservado


def test_sin_url_se_usa_sqlite_local(tmp_path):
    store = open_storage(Settings(database=tmp_path / "v.sqlite3"))
    assert isinstance(store, SQLiteStore)
    assert store.path == tmp_path / "v.sqlite3"


def test_url_definida_usa_postgres_sin_caer_a_sqlite(tmp_path):
    pytest.importorskip("psycopg")
    from vigia_api.postgres_store import PostgresStore

    settings = Settings(database=tmp_path / "v.sqlite3", database_url=SECRET_URL)
    store = open_storage(settings)
    assert isinstance(store, PostgresStore) and isinstance(store, Storage)
    assert "clave-de-prueba" not in repr(store)
    assert not (tmp_path / "v.sqlite3").exists()


def test_sin_driver_postgres_no_cae_en_silencio_a_sqlite(tmp_path, monkeypatch):
    monkeypatch.setitem(sys.modules, "psycopg", None)  # simula el grupo postgres sin instalar
    settings = Settings(database=tmp_path / "v.sqlite3", database_url=SECRET_URL)
    with pytest.raises(StorageNotAvailable) as error:
        open_storage(settings)
    assert "clave-de-prueba" not in str(error.value)
    with pytest.raises(StorageNotAvailable):
        create_app(settings)
    assert not (tmp_path / "v.sqlite3").exists()


def test_la_url_se_lee_del_entorno_sin_aparecer_en_repr(monkeypatch):
    monkeypatch.setenv("VIGIA_DATABASE_URL", SECRET_URL)
    settings = Settings.from_env()
    assert settings.database_url == SECRET_URL
    assert "clave-de-prueba" not in repr(settings)


def test_url_vacia_equivale_a_no_definida(monkeypatch):
    monkeypatch.setenv("VIGIA_DATABASE_URL", "")
    assert Settings.from_env().database_url is None


def test_url_que_no_es_postgres_se_rechaza_sin_repetirla():
    with pytest.raises(ValueError) as error:
        Settings(database_url="mysql://usuario:otra-clave@host/db")
    assert "otra-clave" not in str(error.value)


# Comprobaciones estáticas de las migraciones: corren siempre, sin PostgreSQL.


def migration_sql() -> list[tuple[str, str]]:
    files = sorted(MIGRATIONS.glob("*.sql"))
    assert files, "No hay migraciones PostgreSQL."
    return [(path.name, path.read_text(encoding="utf-8")) for path in files]


def test_migraciones_numeradas_y_transaccionales():
    for name, sql in migration_sql():
        assert re.fullmatch(r"\d{4}_[a-z0-9_]+\.sql", name), name
        statements = sql.strip().splitlines()
        code = [line for line in statements if line.strip() and not line.startswith("--")]
        assert code[0] == "BEGIN;" and code[-1] == "COMMIT;", name
        assert f"VALUES ('{name[:4]}'" in sql, f"{name} no se registra en schema_migrations"


def test_migraciones_sin_secretos_ni_tablas_publicas():
    for name, sql in migration_sql():
        lowered = sql.lower()
        # Un nombre de columna para un hash no es una contraseña incrustada.
        without_identifiers = re.sub(r"\bpassword_hash\b", "", lowered)
        for forbidden in ("password", "service_role_key", "supabase.co", "pooler.supabase.com"):
            assert forbidden not in without_identifiers, f"{name} contiene {forbidden}"
        assert "public." not in lowered, f"{name} crea objetos en el esquema expuesto public"
        assert "force row level security" not in lowered, (
            f"{name}: FORCE bloquearía también al backend propietario"
        )
        for table in re.findall(r"create table (vigia\.\w+)", lowered):
            assert table.startswith("vigia."), table
        assert "enable row level security" in lowered or "create table" not in lowered
