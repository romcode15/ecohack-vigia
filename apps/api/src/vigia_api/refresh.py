"""Hourly publication of dated exploratory replays, isolated from public risk snapshots."""

from __future__ import annotations

import sqlite3
import time
from contextlib import closing
from datetime import timedelta
from pathlib import Path

import httpx

from .timeutil import canonical, instant, iso, utc_now


def ledger(database):
    return database.with_name(database.name + ".refresh.sqlite3")


def produce(*, execution_mode="historical_replay"):
    from .basin_weather import basin_weather
    from .preventive import build_indices
    from .timeutil import load_json

    dataset = Path(basin_weather()["dataset"])
    reference = load_json(dataset.read_bytes())["reference_time"]
    run = build_indices(dataset.parent, execution_mode=execution_mode)["run"]
    return reference, run, str(dataset)


def refresh(database, *, clock=utc_now, builder=produce):
    path = ledger(database)
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path, timeout=90)) as db, db:
        db.execute(
            "CREATE TABLE IF NOT EXISTS cycles(reference TEXT PRIMARY KEY,run TEXT,source TEXT)"
        )
        db.execute("CREATE TABLE IF NOT EXISTS failures(at TEXT,reason TEXT)")
        # One writer across processes, separate ledger so normal API reads can continue.
        db.execute("BEGIN IMMEDIATE")
        start = clock().replace(minute=0, second=0, microsecond=0)
        ref = iso(start)
        row = db.execute("SELECT run FROM cycles WHERE reference=?", (ref,)).fetchone()
        if row:
            return {"status": "already_published", "run": row[0], "reference": ref}
        try:
            actual, run, source = builder()
            if instant(actual) != start or clock() >= start + timedelta(hours=1):
                raise ValueError("La captura pertenece a otra hora o ya venció.")
        except (ValueError, OSError, httpx.HTTPError) as exc:
            db.execute("INSERT INTO failures VALUES (?,?)", (iso(clock()), str(exc)))
            db.commit()
            raise
        db.execute("INSERT INTO cycles VALUES (?,?,?)", (ref, run, source))
        return {"status": "published", "run": run, "reference": ref}


def latest(database, now):
    path = ledger(database)
    if not path.is_file():
        return None
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
        if not db.execute("SELECT 1 FROM sqlite_master WHERE name='cycles'").fetchone():
            return None
        row = db.execute(
            "SELECT reference,run FROM cycles WHERE reference<=? ORDER BY reference DESC LIMIT 1",
            (iso(now),),
        ).fetchone()
    if row is None or now >= instant(row[0]) + timedelta(hours=1):
        return None
    return {
        "reference_time": row[0],
        "valid_until": iso(instant(row[0]) + timedelta(hours=1)),
        "execution_mode": "historical_replay",
        "run": row[1],
        "risk_cells_path": f"/api/v1/replays/{row[1]}/risk-cells",
    }


def watch(database):
    while True:
        try:
            print(canonical(refresh(database)), flush=True)
            now = utc_now()
            next_hour = now.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
            time.sleep(max(1, (next_hour - now).total_seconds()))
        except (ValueError, OSError, httpx.HTTPError, sqlite3.OperationalError) as exc:
            print(canonical({"status": "retry_in_300s", "error": str(exc)}), flush=True)
            time.sleep(300)
