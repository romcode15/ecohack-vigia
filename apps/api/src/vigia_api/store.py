from __future__ import annotations

import hashlib
import sqlite3
import uuid
from contextlib import contextmanager
from pathlib import Path

from .contracts import validate_risk_cells
from .storage_errors import SubmissionConflict, same_report
from .timeutil import canonical, iso, load_json, utc_now

SCHEMA_VERSION = 9
_MIGRATION = """
CREATE TABLE IF NOT EXISTS risk_snapshots (
  run_id TEXT PRIMARY KEY,
  execution_mode TEXT NOT NULL,
  hazard TEXT NOT NULL,
  horizon_hours INTEGER NOT NULL,
  reference_time TEXT NOT NULL,
  imported_at TEXT NOT NULL,
  payload_sha256 TEXT NOT NULL,
  payload_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS risk_latest ON risk_snapshots
  (execution_mode, hazard, horizon_hours, reference_time DESC);
CREATE TABLE IF NOT EXISTS weather_captures (
  capture_id TEXT PRIMARY KEY,
  point_id TEXT NOT NULL,
  nature TEXT NOT NULL,
  reference_time TEXT NOT NULL,
  retrieved_at TEXT NOT NULL,
  raw_sha256 TEXT NOT NULL,
  metadata_json TEXT NOT NULL,
  raw_body BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS weather_latest ON weather_captures
  (point_id, nature, reference_time DESC, retrieved_at DESC);
CREATE TABLE IF NOT EXISTS citizen_reports (
  report_id TEXT PRIMARY KEY,
  hazard TEXT NOT NULL,
  description TEXT NOT NULL,
  cell_id TEXT,
  reported_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'pending'
);
"""


class SnapshotConflict(ValueError):
    pass


class SQLiteStore:
    """Almacenamiento SQLite local: desarrollo, pruebas y la v1 en una sola computadora."""

    def __init__(self, path: Path):
        self.path = path

    @contextmanager
    def connection(self):
        connection = sqlite3.connect(self.path, timeout=5)
        connection.row_factory = sqlite3.Row
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    def initialize(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connection() as db:
            version = db.execute("PRAGMA user_version").fetchone()[0]
            if version > SCHEMA_VERSION:
                raise ValueError("La base de datos pertenece a una versión posterior del backend.")
            db.execute("PRAGMA journal_mode=WAL")
            db.executescript(_MIGRATION)
            db.execute("BEGIN IMMEDIATE")
            columns = {row["name"] for row in db.execute("PRAGMA table_info(citizen_reports)")}
            if "data_mode" not in columns:
                # Old rows cannot be assumed real or demo after sharing one database.
                db.execute(
                    "ALTER TABLE citizen_reports ADD COLUMN data_mode TEXT NOT NULL "
                    "DEFAULT 'legacy_unclassified'"
                )
            if "submission_key" not in columns:
                db.execute("ALTER TABLE citizen_reports ADD COLUMN submission_key TEXT")
            if "receipt_hash" not in columns:
                db.execute("ALTER TABLE citizen_reports ADD COLUMN receipt_hash TEXT")
            db.execute(
                "CREATE INDEX IF NOT EXISTS citizen_report_receipts ON citizen_reports"
                "(receipt_hash,received_at DESC) WHERE receipt_hash IS NOT NULL"
            )
            db.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS report_submission_key"
                " ON citizen_reports(data_mode, submission_key)"
            )
            db.execute(
                "CREATE INDEX IF NOT EXISTS report_mode_date ON citizen_reports "
                "(data_mode, received_at DESC, report_id DESC)"
            )
        from .governance import Governance

        Governance(self).initialize_sqlite()
        from .installations import Installations

        Installations(self).initialize_sqlite()
        from .incidents import Incidents

        Incidents(self).initialize_sqlite()
        from .alert_repository import AlertRepository

        AlertRepository(self).initialize_sqlite()
        with self.connection() as db:
            db.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")

    def import_risk(self, document: dict) -> str:
        validate_risk_cells(document)
        payload = canonical(document)
        digest = hashlib.sha256(payload.encode()).hexdigest()
        m = document["metadata"]
        with self.connection() as db:
            existing = db.execute(
                "SELECT payload_sha256 FROM risk_snapshots WHERE run_id=?", (m["run_id"],)
            ).fetchone()
            if existing:
                if existing["payload_sha256"] != digest:
                    raise SnapshotConflict(
                        "El run_id ya existe con otros datos; usa una ejecución nueva."
                    )
                return m["run_id"]
            db.execute(
                "INSERT INTO risk_snapshots VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    m["run_id"],
                    m["execution_mode"],
                    m["hazard"],
                    m["horizon_hours"],
                    iso_from_text(m["reference_time"]),
                    iso(utc_now()),
                    digest,
                    payload,
                ),
            )
        return m["run_id"]

    def latest_risk(self, mode: str, hazard: str, horizon: int, as_of: str) -> dict | None:
        with self.connection() as db:
            row = db.execute(
                """SELECT payload_json, payload_sha256 FROM risk_snapshots
                WHERE execution_mode=? AND hazard=? AND horizon_hours=? AND reference_time<=?
                ORDER BY reference_time DESC, imported_at DESC, run_id DESC LIMIT 1""",
                (mode, hazard, horizon, as_of),
            ).fetchone()
        if not row:
            return None
        if hashlib.sha256(row["payload_json"].encode()).hexdigest() != row["payload_sha256"]:
            raise ValueError("La instantánea almacenada no coincide con su hash.")
        return load_json(row["payload_json"])

    def save_weather(self, metadata: dict, raw: bytes) -> str:
        digest = hashlib.sha256(raw).hexdigest()
        if metadata["source"]["sha256"] != digest:
            raise ValueError("La captura no coincide con el hash declarado.")
        payload = canonical(metadata)
        with self.connection() as db:
            existing = db.execute(
                "SELECT metadata_json FROM weather_captures WHERE capture_id=?",
                (metadata["capture_id"],),
            ).fetchone()
            if existing and existing["metadata_json"] != payload:
                raise SnapshotConflict("La captura ya existe con otros metadatos.")
            db.execute(
                "INSERT OR IGNORE INTO weather_captures VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    metadata["capture_id"],
                    metadata["point"]["id"],
                    metadata["source"]["nature"],
                    metadata["reference_time"],
                    metadata["source"]["retrieved_at"],
                    digest,
                    payload,
                    raw,
                ),
            )
        return metadata["capture_id"]

    def weather_capture(self, capture_id: str) -> tuple[dict, bytes] | None:
        with self.connection() as db:
            row = db.execute(
                "SELECT metadata_json, raw_body, raw_sha256 FROM weather_captures "
                "WHERE capture_id=?",
                (capture_id,),
            ).fetchone()
        if row is None:
            return None
        if hashlib.sha256(row["raw_body"]).hexdigest() != row["raw_sha256"]:
            raise ValueError("La captura almacenada no coincide con su hash.")
        return load_json(row["metadata_json"]), row["raw_body"]

    def latest_weather_id(self, point_id: str, as_of: str) -> str | None:
        with self.connection() as db:
            row = db.execute(
                """SELECT capture_id FROM weather_captures
                WHERE point_id=? AND nature='forecast' AND reference_time<=? AND retrieved_at<=?
                ORDER BY reference_time DESC, retrieved_at DESC, capture_id DESC LIMIT 1""",
                (point_id, as_of, as_of),
            ).fetchone()
        return row["capture_id"] if row else None

    def add_report(self, report: dict, *, received_at: str) -> dict:
        """Guarda un reporte ciudadano tal como llegó; la revisión humana queda pendiente."""
        stored = {
            "report_id": "rep_" + uuid.uuid4().hex,
            "received_at": received_at,
            **report,
            "submission_key": report.get("submission_key"),
            "receipt_hash": report.get("receipt_hash"),
        }
        with self.connection() as db:
            inserted = db.execute(
                "INSERT INTO citizen_reports "
                "(report_id, hazard, description, cell_id, reported_at, received_at, data_mode,"
                " submission_key, receipt_hash) "
                "VALUES (:report_id, :hazard, :description, :cell_id, :reported_at, :received_at, "
                ":data_mode, :submission_key, :receipt_hash) "
                "ON CONFLICT(data_mode, submission_key) DO NOTHING",
                stored,
            )
            if not inserted.rowcount:
                existing = dict(
                    db.execute(
                        "SELECT * FROM citizen_reports WHERE data_mode=? AND submission_key=?",
                        (stored["data_mode"], stored["submission_key"]),
                    ).fetchone()
                )
                if not same_report(existing, stored):
                    raise SubmissionConflict("La clave de envío ya corresponde a otro reporte.")
                return existing
        return stored

    def reports(
        self, mode: str, *, limit: int, cursor: str | None = None, hazard: str | None = None
    ) -> tuple[list[dict], str | None]:
        # Public metadata only: unreviewed free text is not republished.
        query = (
            "SELECT report_id, hazard, cell_id, reported_at, received_at, review_status, "
            "data_mode FROM citizen_reports WHERE data_mode=?"
        )
        args: list = [mode]
        if hazard is not None:
            query += " AND hazard=?"
            args.append(hazard)
        if cursor is not None:
            with self.connection() as db:
                anchor = db.execute(
                    "SELECT received_at FROM citizen_reports WHERE report_id=? AND data_mode=?",
                    (cursor, mode),
                ).fetchone()
            if anchor is None:
                raise ValueError("Cursor de reportes no válido para este modo.")
            query += " AND (received_at, report_id) < (?, ?)"
            args.extend([anchor["received_at"], cursor])
        query += " ORDER BY received_at DESC, report_id DESC LIMIT ?"
        args.append(limit + 1)
        with self.connection() as db:
            rows = [dict(row) for row in db.execute(query, args)]
        return rows[:limit], rows[limit - 1]["report_id"] if len(rows) > limit else None

    def counts(self) -> dict:
        with self.connection() as db:
            return {
                "risk_snapshots_by_mode": {
                    row["execution_mode"]: row["count"]
                    for row in db.execute(
                        "SELECT execution_mode, COUNT(*) AS count FROM risk_snapshots "
                        "GROUP BY execution_mode"
                    )
                },
                "risk_snapshots": db.execute("SELECT COUNT(*) FROM risk_snapshots").fetchone()[0],
                "weather_captures": db.execute("SELECT COUNT(*) FROM weather_captures").fetchone()[
                    0
                ],
                "citizen_reports": db.execute("SELECT COUNT(*) FROM citizen_reports").fetchone()[0],
                "citizen_reports_by_mode": {
                    row["data_mode"]: row["count"]
                    for row in db.execute(
                        "SELECT data_mode, COUNT(*) AS count FROM citizen_reports "
                        "GROUP BY data_mode"
                    )
                },
                "database_schema_version": db.execute("PRAGMA user_version").fetchone()[0],
            }


# Nombre anterior, conservado para scripts y pruebas existentes.
Store = SQLiteStore


def iso_from_text(value: str) -> str:
    from .timeutil import instant

    return iso(instant(value))
