"""Metadata-only diagnosis. No secrets, report contents or geoprocessing imports."""

import sqlite3
from contextlib import closing
from datetime import timedelta

from .timeutil import instant, iso

SAFE_FAILURES = {
    "ValueError",
    "OSError",
    "StorageUnavailable",
    "ObjectIntegrityError",
    "HTTPError",
    "HTTPStatusError",
    "ConnectError",
    "ReadTimeout",
}


def pipeline_status(store, settings, now):
    reference = None
    attempt = None
    failure = None
    mode = "historical_replay"
    if settings.database_url:
        with store._connect() as db:
            latest = db.execute(
                "SELECT r.reference_time,r.execution_mode FROM vigia.latest_publication p JOIN"
                " vigia.engine_runs r USING(run_id) WHERE p.scope='damas_pilot'"
            ).fetchone()
            if latest:
                reference = latest["reference_time"]
                mode = latest["execution_mode"]
            row = db.execute(
                "SELECT status,claimed_at,lease_until,"
                "lease_until>clock_timestamp() AS alive FROM vigia.pipeline_cycles"
                " WHERE cycle_key LIKE 'damas_pilot:%' ORDER BY claimed_at DESC LIMIT 1"
            ).fetchone()
            if row:
                state = row["status"]
                if state == "claimed":
                    state = "running" if row["alive"] else "interrupted"
                attempt = {"state": state, "at": iso(row["claimed_at"])}
            row = db.execute(
                "SELECT failed_at,reason FROM vigia.pipeline_failures"
                " WHERE cycle_key LIKE 'damas_pilot:%' ORDER BY failed_at DESC LIMIT 1"
            ).fetchone()
            if row:
                failure = {
                    "at": iso(row["failed_at"]),
                    "category": row["reason"]
                    if row["reason"] in SAFE_FAILURES
                    else "WorkerFailure",
                }
    else:
        from .refresh import ledger

        path = ledger(settings.database)
        if path.is_file():
            with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
                tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master")}
                if "cycles" in tables:
                    row = db.execute(
                        "SELECT reference FROM cycles ORDER BY reference DESC LIMIT 1"
                    ).fetchone()
                    if row:
                        reference = instant(row[0])
                if "failures" in tables:
                    row = db.execute("SELECT at FROM failures ORDER BY at DESC LIMIT 1").fetchone()
                    if row:
                        failure = {"at": row[0], "category": "WorkerFailure"}
    expires = reference + timedelta(hours=1) if reference else None
    fresh = bool(reference and reference <= now < expires)
    state = "fresh" if fresh else "expired" if reference else "missing"
    return {
        "state": state,
        "fresh": fresh,
        "checked_at": iso(now),
        "reference_time": iso(reference) if reference else None,
        "valid_until": iso(expires) if expires else None,
        "last_attempt": attempt,
        "last_failure": failure,
        "execution_mode": mode,
        "objects_checked": False,
        "notice": "Estado de publicación; no valida precisión predictiva ni emisión de avisos.",
    }
