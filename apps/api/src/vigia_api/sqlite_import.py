"""Importación SQLite v3–v6 sin transferir sesiones, instalaciones ni aprobaciones."""

from __future__ import annotations

import hashlib
import re
import sqlite3
from pathlib import Path

from .contracts import validate_risk_cells
from .report_territory import reporting_cells
from .storage_errors import same_report
from .store import SnapshotConflict
from .timeutil import canonical, instant, load_json


def import_sqlite(store, source: Path, modes: list[str], *, apply: bool = False) -> dict:
    source = source.resolve(strict=True)
    if not modes or set(modes) - {"real", "demonstration", "legacy_unclassified"}:
        raise ValueError("Selecciona explícitamente los modos de reporte que se importarán.")
    with sqlite3.connect(source.as_uri() + "?mode=ro", uri=True) as db:
        db.row_factory = sqlite3.Row
        db.execute("BEGIN")
        if db.execute("PRAGMA user_version").fetchone()[0] not in {3, 4, 5, 6, 7, 8, 9}:
            raise ValueError("El origen debe tener esquema SQLite v3, v4, v5 o v6.")
        reports = [
            dict(r) for r in db.execute("SELECT * FROM citizen_reports") if r["data_mode"] in modes
        ]
        risks = [dict(r) for r in db.execute("SELECT * FROM risk_snapshots")]
        weather = [dict(r) for r in db.execute("SELECT * FROM weather_captures")]

    # Comprobar todo el plan antes de escribir; nunca reclasificar filas antiguas.
    for row in reports:
        if not re.fullmatch(r"rep_[a-f0-9]{32}", row["report_id"]):
            raise ValueError("El origen contiene un identificador de reporte no válido.")
        if row["review_status"] != "pending":
            raise ValueError("La importación no puede atribuir revisión humana.")
        if row["cell_id"] is not None and row["cell_id"] not in reporting_cells():
            raise ValueError("Un reporte no pertenece al territorio provincial.")
        if (
            row["hazard"] not in {"flood", "landslide", "road", "sinkhole", "other"}
            or not 1 <= len(row["description"].strip()) <= 500
        ):
            raise ValueError("Un reporte de origen no cumple el contrato.")
        instant(row["reported_at"])
        instant(row["received_at"])
    for row in risks:
        m = validate_risk_cells(load_json(row["payload_json"]))["metadata"]
        if any(
            row[key] != m[key] for key in ("run_id", "execution_mode", "hazard", "horizon_hours")
        ) or instant(row["reference_time"]) != instant(m["reference_time"]):
            raise ValueError("La identidad de una instantánea de origen es inconsistente.")
        if hashlib.sha256(row["payload_json"].encode()).hexdigest() != row["payload_sha256"]:
            raise ValueError("Una instantánea de origen no coincide con su hash.")
    for row in weather:
        if hashlib.sha256(row["raw_body"]).hexdigest() != row["raw_sha256"]:
            raise ValueError("Un original meteorológico de origen no coincide con su hash.")
        metadata = load_json(row["metadata_json"])
        if (
            metadata["capture_id"] != row["capture_id"]
            or metadata["source"]["sha256"] != row["raw_sha256"]
        ):
            raise ValueError("Los metadatos de origen no coinciden con el original.")

    inventory = {
        "reports": sorted(
            (r["report_id"], hashlib.sha256(canonical(r).encode()).hexdigest()) for r in reports
        ),
        "snapshots": sorted((r["run_id"], r["payload_sha256"]) for r in risks),
        "weather": sorted((r["capture_id"], r["raw_sha256"]) for r in weather),
    }
    result = {
        "dry_run": not apply,
        "report_modes": sorted(set(modes)),
        "counts": {
            "reports": len(reports),
            "risk_snapshots": len(risks),
            "weather_captures": len(weather),
        },
        "inventory_sha256": hashlib.sha256(canonical(inventory).encode()).hexdigest(),
        "notice": "Importación reanudable por ID. Conserva fechas/modos. No modifica el origen.",
    }
    if not apply:
        return result
    for row in reports:
        with store._connect() as db:
            db.execute(
                "INSERT INTO vigia.citizen_reports"
                "(report_id,hazard,description,cell_id,reported_at,"
                "received_at,data_mode,review_status,submission_key,imported_from)"
                " VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,'sqlite_v3')"
                " ON CONFLICT(report_id) DO NOTHING",
                tuple(
                    row[k]
                    for k in (
                        "report_id",
                        "hazard",
                        "description",
                        "cell_id",
                        "reported_at",
                        "received_at",
                        "data_mode",
                        "review_status",
                    )
                )
                + (row.get("submission_key"),),
            )
            saved = db.execute(
                "SELECT * FROM vigia.citizen_reports WHERE report_id=%s", (row["report_id"],)
            ).fetchone()
            if (
                not same_report({**saved, "reported_at": saved["reported_at"].isoformat()}, row)
                or instant(row["received_at"]) != saved["received_at"]
            ):
                raise SnapshotConflict("Un ID de reporte importado ya corresponde a otros datos.")
    for row in risks:
        store.import_risk(load_json(row["payload_json"]))
    for row in weather:
        store.save_weather(load_json(row["metadata_json"]), row["raw_body"])
    return result
