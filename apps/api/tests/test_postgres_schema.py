"""Integración con PostgreSQL (H09). Se ejecuta con: npm.cmd run api:test:postgres

Requiere VIGIA_TEST_DATABASE_URL apuntando a una base cuyo nombre empiece por "vigia_test".
La prueba borra y recrea el esquema `vigia` en esa base: nunca se ejecuta contra otra.
"""

import os
import uuid
from pathlib import Path
from urllib.parse import urlparse

import pytest

psycopg = pytest.importorskip("psycopg", reason="Instala el grupo postgres: api:setup")

URL = os.environ.get("VIGIA_TEST_DATABASE_URL", "")
MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations/postgres"

if not URL:
    pytest.skip(
        "Define VIGIA_TEST_DATABASE_URL para la integración PostgreSQL", allow_module_level=True
    )
if not urlparse(URL).path.lstrip("/").startswith("vigia_test"):
    pytest.skip(
        "Por seguridad, la base de prueba debe llamarse vigia_test*; no se tocó la indicada.",
        allow_module_level=True,
    )

SHA = "a" * 64


def rep_id() -> str:
    return "rep_" + uuid.uuid4().hex


@pytest.fixture(scope="module")
def db():
    with psycopg.connect(URL, autocommit=True) as connection:
        connection.execute("DROP SCHEMA IF EXISTS vigia CASCADE")
        for role in ("anon", "authenticated"):
            exists = connection.execute(
                "SELECT 1 FROM pg_roles WHERE rolname = %s", (role,)
            ).fetchone()
            if not exists:
                connection.execute(f'CREATE ROLE "{role}" NOLOGIN')
        for path in sorted(MIGRATIONS.glob("*.sql")):
            connection.execute(path.read_text(encoding="utf-8"))
        yield connection


def report(db, **changes):
    values = {
        "report_id": rep_id(),
        "hazard": "flood",
        "description": "Agua sobre la vía.",
        "cell_id": "8766d3680ffffff",
        "reported_at": "2026-12-09T12:00:00Z",
        "data_mode": "demonstration",
        "submission_key": None,
        "imported_from": None,
    }
    values.update(changes)
    db.execute(
        "INSERT INTO vigia.citizen_reports (report_id, hazard, description, cell_id, reported_at,"
        " data_mode, submission_key, imported_from) VALUES (%(report_id)s, %(hazard)s,"
        " %(description)s, %(cell_id)s, %(reported_at)s, %(data_mode)s, %(submission_key)s,"
        " %(imported_from)s)",
        values,
    )
    return values["report_id"]


def test_migraciones_registradas(db):
    versions = [row[0] for row in db.execute("SELECT version FROM vigia.schema_migrations")]
    assert versions == sorted(path.name[:4] for path in MIGRATIONS.glob("*.sql"))


def test_todas_las_tablas_con_rls(db):
    rows = db.execute(
        "SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'vigia'"
    ).fetchall()
    assert rows and all(enabled for _, enabled in rows)


@pytest.mark.parametrize("role", ["anon", "authenticated"])
@pytest.mark.parametrize(
    "table",
    [
        "citizen_reports",
        "installations",
        "installation_subscriptions",
        "installation_preferences",
        "alert_rule_versions",
        "alert_jobs",
        "alert_states",
        "alert_episodes",
        "alert_events",
        "alert_recipients",
        "notification_outbox",
        "notification_attempts",
        "alert_open_events",
        "staff_permissions",
        "incident_coordination",
        "incident_rule_versions",
        "incidents",
        "incident_reviews",
        "incident_status_events",
        "incident_commands",
    ],
)
def test_roles_de_cliente_sin_acceso(db, role, table):
    with db.transaction(force_rollback=True):
        db.execute(f'SET LOCAL ROLE "{role}"')
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            db.execute(f"SELECT * FROM vigia.{table}")


def test_reporte_valido_y_restricciones(db):
    report(db)
    invalid = [
        {"description": "   "},
        {"hazard": "fire"},
        {"cell_id": "no-h3"},
        {"data_mode": "legacy_unclassified"},  # solo permitido con origen de importación
    ]
    for changes in invalid:
        with pytest.raises(psycopg.errors.CheckViolation), db.transaction():
            report(db, **changes)
    report(db, data_mode="legacy_unclassified", imported_from="sqlite_v3")


def test_el_cliente_no_puede_fijar_un_estado_de_revision(db):
    with pytest.raises(psycopg.errors.CheckViolation), db.transaction():
        db.execute(
            "INSERT INTO vigia.citizen_reports (report_id, hazard, description, reported_at,"
            " data_mode, review_status) VALUES (%s, 'road', 'x', now(), 'real', 'accepted')",
            (rep_id(),),
        )


def test_clave_de_envio_evita_duplicados_solo_dentro_del_modo(db):
    key = uuid.uuid4()
    report(db, submission_key=key)
    with pytest.raises(psycopg.errors.UniqueViolation), db.transaction():
        report(db, submission_key=key)
    report(db, submission_key=key, data_mode="real")


def run(db, run_id: str) -> None:
    db.execute(
        "INSERT INTO vigia.terrain_versions VALUES ('terreno-prueba', '{}', 'h03a', 30, '{}',"
        " 'mem://terreno', %s) ON CONFLICT DO NOTHING",
        (SHA,),
    )
    db.execute(
        "INSERT INTO vigia.engine_runs (run_id, scope, execution_mode, reference_time,"
        " code_version, design_version, design_sha256, terrain_id, inputs, status) VALUES"
        " (%s, 'damas_pilot', 'historical_replay', '2026-12-09T12:00:00Z', 'test',"
        " 'damas-design-0.1', %s, 'terreno-prueba', '{}', 'validated')",
        (run_id, SHA),
    )


def output(db, run_id: str, hazard: str, horizon: int, verified: bool) -> None:
    db.execute(
        "INSERT INTO vigia.run_outputs VALUES (%s, %s, %s, 'mem://capa', %s, 'mem://traza', %s,"
        " '2026-12-09T12:00:00Z', '2026-12-09T18:00:00Z', CASE WHEN %s THEN now() END)",
        (run_id, hazard, horizon, SHA, SHA, verified),
    )


def test_publicacion_solo_con_cuatro_capas_verificadas(db):
    run(db, "20261209T120000000001Z")
    output(db, "20261209T120000000001Z", "flood", 6, True)
    output(db, "20261209T120000000001Z", "flood", 24, True)
    output(db, "20261209T120000000001Z", "landslide", 6, True)
    output(db, "20261209T120000000001Z", "landslide", 24, False)  # objeto aún sin comprobar
    with pytest.raises(psycopg.errors.RaiseException), db.transaction():
        db.execute("SELECT vigia.publish_run('20261209T120000000001Z')")
    assert db.execute("SELECT count(*) FROM vigia.latest_publication").fetchone()[0] == 0

    db.execute(
        "UPDATE vigia.run_outputs SET verified_at = now()"
        " WHERE run_id = '20261209T120000000001Z' AND hazard = 'landslide' AND horizon_hours = 24"
    )
    db.execute("SELECT vigia.publish_run('20261209T120000000001Z')")
    latest = db.execute("SELECT run_id FROM vigia.latest_publication").fetchone()[0]
    assert latest == "20261209T120000000001Z"


def test_un_ciclo_solo_se_reclama_una_vez(db):
    claim = (
        "INSERT INTO vigia.pipeline_cycles (cycle_key, status, worker)"
        " VALUES ('2026-12-09T13:00:00Z', 'claimed', %s) ON CONFLICT DO NOTHING RETURNING cycle_key"
    )
    first = db.execute(claim, ("worker-a",)).fetchone()
    second = db.execute(claim, ("worker-b",)).fetchone()
    assert first is not None and second is None
    with pytest.raises(psycopg.errors.CheckViolation), db.transaction():
        db.execute(
            "UPDATE vigia.pipeline_cycles SET status = 'published'"
            " WHERE cycle_key = '2026-12-09T13:00:00Z'"
        )
