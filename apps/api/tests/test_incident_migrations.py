"""F4 upgrades retain existing F3 private credentials, events and pending deliveries."""

from test_alert_engine import link, run_eval
from test_storage_parity import postgres_schema as postgres_schema

from vigia_api.alert_repository import AlertRepository
from vigia_api.config import REPO_ROOT
from vigia_api.governance import SCHEMA as GOVERNANCE_SCHEMA
from vigia_api.governance import Governance
from vigia_api.installations import Installations
from vigia_api.migrations import available, migrate
from vigia_api.notification_outbox import NotificationOutbox
from vigia_api.objects import LocalObjectStore
from vigia_api.postgres_store import PostgresStore
from vigia_api.store import _MIGRATION, SQLiteStore
from vigia_api.timeutil import iso


def snapshot(store):
    names = [
        "installations",
        "installation_subscriptions",
        "installation_preferences",
        "alert_episodes",
        "alert_events",
        "alert_recipients",
        "notification_outbox",
    ]
    with Governance(store).transaction() as q:
        return {
            name: [
                {k: v for k, v in dict(row).items() if k != "incident_id"}
                for row in q("SELECT * FROM @" + name).fetchall()
            ]
            for name in names
        }


def check_existing_alert_after_upgrade(store, token, now, before):
    store.initialize()
    store.initialize()
    assert snapshot(store) == before
    body = AlertRepository(store).page([token], iso(now))
    assert len(body["alerts"]) == 1 and body["alerts"][0]["original"]["kind"] == "priority"
    outbox = NotificationOutbox(store)
    claim = outbox.claim(iso(now))
    assert claim and outbox.complete_test(claim, iso(now))


def test_sqlite_v7_to_v8_preserves_existing_f3_deliveries_and_foreign_keys(tmp_path):
    store = SQLiteStore(tmp_path / "v7.sqlite3")
    with store.connection() as db:
        db.executescript(_MIGRATION + GOVERNANCE_SCHEMA)
    Installations(store).initialize_sqlite()
    old = (REPO_ROOT / "apps/api/migrations/postgres/0005_avisos_bandeja_outbox.sql").read_text(
        encoding="utf8"
    )
    old = old[old.index("CREATE TABLE") : old.index("DO $$")].replace("vigia.", "")
    with store.connection() as db:
        db.executescript(old)
        db.execute("PRAGMA user_version=7")
    token, _ = link(store)
    _, now = run_eval(store)
    before = snapshot(store)
    check_existing_alert_after_upgrade(store, token, now, before)
    with store.connection() as db:
        assert db.execute("PRAGMA foreign_key_check").fetchall() == []
        assert db.execute("PRAGMA user_version").fetchone()[0] == 9
        assert db.execute("SELECT count(*) FROM incidents").fetchone()[0] == 0


def test_postgres_0005_to_0006_preserves_existing_f3_deliveries(postgres_schema, tmp_path):
    import psycopg

    with psycopg.connect(postgres_schema, autocommit=True) as db:
        db.execute("DROP SCHEMA vigia CASCADE")
        for version, path in available():
            if version < "0006":
                db.execute(path.read_text(encoding="utf8"))
    store = PostgresStore(postgres_schema, LocalObjectStore(tmp_path / "objects"))
    token, _ = link(store)
    _, now = run_eval(store)
    before = snapshot(store)
    assert migrate(postgres_schema)["applied"] == ["0006", "0007", "0008"]
    check_existing_alert_after_upgrade(store, token, now, before)
