"""Additive upgrades preserve prior reports; installation credentials are never imported."""

from uuid import uuid4

import pytest
from test_storage_parity import postgres_schema as postgres_schema
from test_storage_parity import report

from vigia_api.migrations import available, migrate
from vigia_api.store import SQLiteStore


def test_staged_receipts_require_column_before_accepting_0006(postgres_schema, tmp_path):
    import psycopg

    from vigia_api.objects import LocalObjectStore
    from vigia_api.postgres_store import PostgresStore, SchemaNotReady

    store = PostgresStore(postgres_schema, LocalObjectStore(tmp_path / "objects"))
    with psycopg.connect(postgres_schema) as db:
        db.execute("DELETE FROM vigia.schema_migrations WHERE version IN ('0007','0008')")
    try:
        store.initialize()  # Staged column supports the two-phase live rollout.
        with psycopg.connect(postgres_schema) as db:
            db.execute("ALTER TABLE vigia.citizen_reports DROP COLUMN receipt_hash")
        with pytest.raises(SchemaNotReady):
            store.initialize()
    finally:
        migrate(postgres_schema)


def test_unstaged_categories_block_startup(postgres_schema, tmp_path):
    import psycopg

    from vigia_api.objects import LocalObjectStore
    from vigia_api.postgres_store import PostgresStore, SchemaNotReady

    with psycopg.connect(postgres_schema) as db:
        db.execute("DELETE FROM vigia.schema_migrations WHERE version='0008'")
        db.execute("ALTER TABLE vigia.citizen_reports DROP CONSTRAINT citizen_reports_hazard_check")
    try:
        with pytest.raises(SchemaNotReady):
            PostgresStore(postgres_schema, LocalObjectStore(tmp_path)).initialize()
    finally:
        migrate(postgres_schema)


def test_sqlite_v5_upgrade_keeps_report_and_creates_private_tables(tmp_path):
    store = SQLiteStore(tmp_path / "existing.sqlite3")
    store.initialize()
    receipt = report(store, "demonstration", 1)
    with store.connection() as db:
        before = dict(db.execute("SELECT * FROM citizen_reports").fetchone())
        db.executescript(
            "DROP TABLE installation_subscriptions; DROP TABLE installation_preferences; "
            "DROP TABLE installations; PRAGMA user_version=5;"
        )
    store.initialize()
    with store.connection() as db:
        assert dict(db.execute("SELECT * FROM citizen_reports").fetchone()) == before
        assert before["report_id"] == receipt["report_id"]
        assert db.execute("PRAGMA user_version").fetchone()[0] == 9
        assert db.execute("SELECT count(*) FROM installations").fetchone()[0] == 0


def test_postgres_0003_upgrade_is_additive(postgres_schema):
    import psycopg

    with psycopg.connect(postgres_schema, autocommit=True) as db:
        db.execute("DROP SCHEMA vigia CASCADE")
        for version, path in available():
            if version < "0004":
                db.execute(path.read_text(encoding="utf8"))
        report_id = "rep_" + uuid4().hex
        db.execute(
            "INSERT INTO vigia.citizen_reports(report_id,hazard,description,reported_at,data_mode)"
            " VALUES(%s,'road','Existing private report','2026-12-10T16:00:00Z','real')",
            (report_id,),
        )
        before = db.execute("SELECT * FROM vigia.citizen_reports").fetchone()
    assert migrate(postgres_schema)["applied"] == ["0004", "0005", "0006", "0007", "0008"]
    with psycopg.connect(postgres_schema, autocommit=True) as db:
        after = db.execute("SELECT * FROM vigia.citizen_reports").fetchone()
        assert after[: len(before)] == before
        assert after[-1] is None  # Legacy reports do not acquire an author credential.
        assert db.execute("SELECT count(*) FROM vigia.installations").fetchone()[0] == 0
        assert db.execute(
            "SELECT version FROM vigia.schema_migrations ORDER BY version"
        ).fetchall() == [(version,) for version, _ in available()]


def test_postgres_0004_upgrade_keeps_installation_and_zones(postgres_schema):
    import psycopg

    with psycopg.connect(postgres_schema, autocommit=True) as db:
        db.execute("DROP SCHEMA vigia CASCADE")
        for version, path in available():
            if version < "0005":
                db.execute(path.read_text(encoding="utf8"))
        db.execute(
            "INSERT INTO vigia.installations VALUES "
            "('inst_preserved','android','hash_not_a_real_credential',NULL,NULL,'zones-v1',0,"
            "'2026-12-10T16:00:00.000Z','2026-12-10T16:00:00.000Z','2027-01-09T16:00:00.000Z')"
        )
        db.execute(
            "INSERT INTO vigia.installation_preferences(installation_id) VALUES('inst_preserved')"
        )
        db.execute(
            "INSERT INTO vigia.installation_subscriptions "
            "VALUES('inst_preserved','8766d3680ffffff')"
        )
        before = db.execute("SELECT * FROM vigia.installations").fetchone()
    assert migrate(postgres_schema)["applied"] == ["0005", "0006", "0007", "0008"]
    with psycopg.connect(postgres_schema) as db:
        assert db.execute("SELECT * FROM vigia.installations").fetchone() == before
        row = db.execute(
            "SELECT cell_id,subscribed_at FROM vigia.installation_subscriptions"
        ).fetchone()
        assert row == ("8766d3680ffffff", "1970-01-01T00:00:00.000Z")
        assert db.execute("SELECT count(*) FROM vigia.alert_events").fetchone()[0] == 0
