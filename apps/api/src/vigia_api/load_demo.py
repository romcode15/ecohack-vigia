"""Carga sintética H08, en su propio SQLite y con claves estables de demostración."""

from __future__ import annotations

import argparse
import sqlite3
from datetime import timedelta
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from .config import REPO_ROOT
from .main import seed_demo
from .report_territory import reporting_cells
from .store import SQLiteStore
from .timeutil import canonical, instant, iso


def seed(path: Path, count: int) -> dict:
    if not 1 <= count <= 1000:
        raise ValueError("Selecciona entre 1 y 1000 demostraciones.")
    if path.exists():
        with sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True) as db:
            columns = {r[1] for r in db.execute("PRAGMA table_info(citizen_reports)")}
            if (
                "data_mode" not in columns
                or db.execute(
                    "SELECT count(*) FROM citizen_reports WHERE data_mode <> 'demonstration'"
                ).fetchone()[0]
            ):
                raise ValueError("La base de carga debe contener únicamente demostraciones.")
    store = SQLiteStore(path)
    store.initialize()
    seed_demo(store)
    zones = sorted(reporting_cells())
    start = instant("2026-12-09T00:00:00Z")
    for index in range(count):
        when = iso(start + timedelta(seconds=index))
        store.add_report(
            {
                "hazard": ["flood", "landslide", "road"][index % 3],
                "description": "DEMOSTRACIÓN de carga H08. No representa un incidente.",
                "cell_id": zones[index % len(zones)],
                "reported_at": when,
                "data_mode": "demonstration",
                "submission_key": str(uuid5(NAMESPACE_URL, f"vigia-h08-load-{index}")),
            },
            received_at=when,
        )
    return {"database": str(path), "mode": "demonstration", "counts": store.counts()}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--count", type=int, default=1000)
    args = parser.parse_args()
    print(canonical(seed(REPO_ROOT / "data/runtime/h08-load.sqlite3", args.count)))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
