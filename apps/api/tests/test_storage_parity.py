"""Paridad de comportamiento entre SQLiteStore y PostgresStore (H09, Subfase B).

Cada prueba corre contra SQLite siempre y contra PostgreSQL cuando VIGIA_TEST_DATABASE_URL apunta a
una base vigia_test*. Si un motor se comporta distinto, la misma prueba falla en ese motor.
"""

import os
from urllib.parse import urlparse

import pytest
from fastapi.testclient import TestClient

from vigia_api.config import Settings
from vigia_api.main import create_app
from vigia_api.report_territory import reporting_cells
from vigia_api.storage import open_storage
from vigia_api.store import SnapshotConflict
from vigia_api.timeutil import instant, iso
from vigia_api.weather import get_point, make_capture

URL = os.environ.get("VIGIA_TEST_DATABASE_URL", "")
NOW = "2026-12-09T15:00:00Z"
ZONES = sorted(reporting_cells())


def postgres_ready() -> str | None:
    if not URL:
        return "Define VIGIA_TEST_DATABASE_URL para la paridad con PostgreSQL"
    if not urlparse(URL).path.lstrip("/").startswith("vigia_test"):
        return "Por seguridad, la base de prueba debe llamarse vigia_test*"
    try:
        import psycopg  # noqa: F401
    except ModuleNotFoundError:
        return "Instala el grupo postgres: api:setup -- --group postgres"
    return None


@pytest.fixture(scope="module")
def postgres_schema():
    reason = postgres_ready()
    if reason:
        pytest.skip(reason)
    import psycopg

    from vigia_api.migrations import migrate

    with psycopg.connect(URL, autocommit=True) as connection:
        connection.execute("DROP SCHEMA IF EXISTS vigia CASCADE")
    migrate(URL)
    return URL


def empty_postgres(url: str) -> None:
    import psycopg

    with psycopg.connect(url, autocommit=True) as connection:
        tables = [
            row[0]
            for row in connection.execute(
                "SELECT tablename FROM pg_tables WHERE schemaname = 'vigia'"
                " AND tablename <> 'schema_migrations'"
            )
        ]
        connection.execute(
            "TRUNCATE " + ", ".join(f"vigia.{name}" for name in tables) + " RESTART IDENTITY"
        )


@pytest.fixture(params=["sqlite", "postgres"])
def settings(request, tmp_path):
    if request.param == "sqlite":
        return Settings(database=tmp_path / "parity.sqlite3")
    url = request.getfixturevalue("postgres_schema")
    empty_postgres(url)
    return Settings(
        database=tmp_path / "unused.sqlite3", database_url=url, objects_path=tmp_path / "objects"
    )


@pytest.fixture
def store(settings):
    instance = open_storage(settings)
    instance.initialize()
    return instance


def capture(raw: bytes, retrieved_at: str = "2026-12-06T22:40:41.890Z") -> dict:
    return make_capture(
        raw=raw,
        point=get_point("alluriquin-anchor"),
        nature="forecast",
        source_url="https://api.open-meteo.com/v1/forecast",
        retrieved_at=retrieved_at,
        reference_time="2026-12-06T22:00:00Z",
    )


def report(store, mode: str, minute: int, hazard: str = "flood") -> dict:
    return store.add_report(
        {
            "hazard": hazard,
            "description": "Descripción privada de prueba",
            "cell_id": ZONES[minute % len(ZONES)],
            "reported_at": f"2026-12-09T14:{minute:02d}:00.000Z",
            "data_mode": mode,
        },
        received_at=f"2026-12-09T14:{minute:02d}:30.000Z",
    )


def test_base_vacia(store):
    counts = store.counts()
    assert counts["risk_snapshots"] == counts["weather_captures"] == counts["citizen_reports"] == 0
    assert counts["database_schema_version"] >= 1


def test_instantanea_ida_y_vuelta_y_conflicto(store, risk_document):
    run_id = store.import_risk(risk_document)
    assert store.import_risk(risk_document) == run_id  # mismo contenido: idempotente
    m = risk_document["metadata"]
    later = iso(instant(m["reference_time"]))
    assert store.latest_risk(m["execution_mode"], m["hazard"], m["horizon_hours"], later) == (
        risk_document
    )
    assert store.latest_risk("operational", m["hazard"], m["horizon_hours"], later) is None
    changed = {**risk_document, "metadata": {**m, "notice": m["notice"] + " (modificado)"}}
    with pytest.raises(SnapshotConflict):
        store.import_risk(changed)
    assert store.counts()["risk_snapshots_by_mode"] == {m["execution_mode"]: 1}


def test_captura_conserva_los_bytes_originales(store, current_raw):
    metadata = capture(current_raw)
    capture_id = store.save_weather(metadata, current_raw)
    assert store.save_weather(metadata, current_raw) == capture_id
    stored, raw = store.weather_capture(capture_id)
    assert raw == current_raw and stored == metadata
    assert store.latest_weather_id("alluriquin-anchor", NOW) == capture_id
    assert store.latest_weather_id("alluriquin-anchor", "2026-12-06T22:30:00Z") is None
    assert store.weather_capture("weather-no-existe") is None


def test_captura_con_hash_incorrecto_no_se_guarda(store, current_raw):
    metadata = capture(current_raw)
    with pytest.raises(ValueError):
        store.save_weather(metadata, current_raw + b" ")
    assert store.counts()["weather_captures"] == 0


def test_captura_repetida_con_otros_metadatos_es_conflicto(store, current_raw):
    metadata = capture(current_raw)
    store.save_weather(metadata, current_raw)
    changed = {**metadata, "limitations": [*metadata["limitations"], "otra nota"]}
    with pytest.raises(SnapshotConflict):
        store.save_weather(changed, current_raw)


def test_reportes_paginados_por_modo_sin_descripcion(store):
    demos = [report(store, "demonstration", minute) for minute in (1, 2, 3)]
    report(store, "real", 4)
    page, cursor = store.reports("demonstration", limit=2)
    assert [r["report_id"] for r in page] == [demos[2]["report_id"], demos[1]["report_id"]]
    assert all("description" not in r for r in page)
    assert page[0] == {
        "report_id": demos[2]["report_id"],
        "hazard": "flood",
        "cell_id": demos[2]["cell_id"],
        "reported_at": "2026-12-09T14:03:00.000Z",
        "received_at": "2026-12-09T14:03:30.000Z",
        "review_status": "pending",
        "data_mode": "demonstration",
    }
    rest, last = store.reports("demonstration", limit=2, cursor=cursor)
    assert [r["report_id"] for r in rest] == [demos[0]["report_id"]] and last is None
    real, _ = store.reports("real", limit=10)
    assert len(real) == 1 and real[0]["data_mode"] == "real"


def test_cursor_de_otro_modo_no_da_acceso(store):
    report(store, "demonstration", 1)
    real = report(store, "real", 2)
    with pytest.raises(ValueError):
        store.reports("demonstration", limit=5, cursor=real["report_id"])


def test_filtro_de_categoria(store):
    report(store, "demonstration", 1, "flood")
    road = report(store, "demonstration", 2, "road")
    rows, _ = store.reports("demonstration", limit=10, hazard="road")
    assert [r["report_id"] for r in rows] == [road["report_id"]]


def test_reporte_persiste_tras_reiniciar_la_api(settings):
    body = {
        "hazard": "road",
        "description": "Árbol caído sobre la vía.",
        "cell_id": ZONES[0],
        "data_mode": "demonstration",
        "reported_at": "2026-12-09T14:59:00Z",
    }
    clock = lambda: instant(NOW)  # noqa: E731
    with TestClient(create_app(settings, clock=clock)) as phone_a:
        sent = phone_a.post("/api/v1/reports", json=body)
        assert sent.status_code == 201, sent.json()
    # Nueva instancia de la API sobre la misma base: equivale a reiniciar el servidor.
    with TestClient(create_app(settings, clock=clock)) as phone_b:
        listed = phone_b.get("/api/v1/reports?data_mode=demonstration").json()["reports"]
        real = phone_b.get("/api/v1/reports?data_mode=real").json()["reports"]
    assert [r["report_id"] for r in listed] == [sent.json()["report_id"]]
    assert "description" not in listed[0]
    assert real == []


def test_respuesta_perdida_no_duplica_y_cambiar_contenido_es_conflicto(settings):
    from uuid import uuid4

    body = {
        "hazard": "road",
        "description": "Prueba idempotente",
        "cell_id": ZONES[0],
        "data_mode": "demonstration",
        "reported_at": "2026-12-09T14:59:00Z",
        "submission_key": str(uuid4()),
    }
    with TestClient(create_app(settings, clock=lambda: instant(NOW))) as client:
        first = client.post("/api/v1/reports", json=body)
        again = client.post("/api/v1/reports", json=body)
        assert first.status_code == again.status_code == 201
        assert first.json() == again.json()
        assert (
            client.post(
                "/api/v1/reports", json={**body, "description": "Otro contenido"}
            ).status_code
            == 409
        )
        public = client.get("/api/v1/reports?data_mode=demonstration").json()["reports"]
        assert len(public) == 1 and "submission_key" not in public[0]
        # La misma clave en otro modo no accede al original ni mezcla sus listados.
        other = client.post("/api/v1/reports", json={**body, "data_mode": "real"})
        assert other.status_code == 201 and other.json()["report_id"] != first.json()["report_id"]
