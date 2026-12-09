from __future__ import annotations

import hashlib
import uuid
from contextlib import contextmanager
from pathlib import Path

from .contracts import validate_risk_cells
from .timeutil import canonical, iso, load_json, utc_now

SCHEMA_PATH = Path(__file__).with_name("schema.sql")


class SnapshotConflict(ValueError):
    pass


class PgStore:
    """PostgreSQL store with the same public shape as the SQLite Store."""

    def __init__(self, dsn: str):
        self.dsn = dsn

    @contextmanager
    def connection(self):
        import psycopg
        from psycopg.rows import dict_row

        with psycopg.connect(self.dsn, row_factory=dict_row) as conn:
            yield conn

    def initialize(self) -> None:
        schema = SCHEMA_PATH.read_text(encoding="utf-8")
        with self.connection() as db:
            db.execute(schema)
            db.commit()

    def import_risk(self, document: dict) -> str:
        validate_risk_cells(document)
        payload = canonical(document)
        digest = hashlib.sha256(payload.encode()).hexdigest()
        m = document["metadata"]
        with self.connection() as db:
            row = db.execute(
                "SELECT payload_sha256 FROM risk_snapshots WHERE run_id=%s", (m["run_id"],)
            ).fetchone()
            if row:
                if row["payload_sha256"] != digest:
                    raise SnapshotConflict(
                        "El run_id ya existe con otros datos; usa una ejecución nueva."
                    )
                return m["run_id"]
            db.execute(
                """INSERT INTO risk_snapshots
                (run_id, execution_mode, hazard, horizon_hours, reference_time, imported_at, payload_sha256, payload_json)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s::jsonb)""",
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
            db.commit()
        return m["run_id"]

    def latest_risk(self, mode: str, hazard: str, horizon: int, as_of: str) -> dict | None:
        with self.connection() as db:
            row = db.execute(
                """SELECT payload_json::text AS payload_json, payload_sha256 FROM risk_snapshots
                WHERE execution_mode=%s AND hazard=%s AND horizon_hours=%s AND reference_time<=%s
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
                "SELECT metadata_json::text AS metadata_json FROM weather_captures WHERE capture_id=%s",
                (metadata["capture_id"],),
            ).fetchone()
            if existing and canonical(load_json(existing["metadata_json"])) != payload:
                raise SnapshotConflict("La captura ya existe con otros metadatos.")
            db.execute(
                """INSERT INTO weather_captures
                (capture_id, point_id, nature, reference_time, retrieved_at, raw_sha256, metadata_json, raw_body)
                VALUES (%s,%s,%s,%s,%s,%s,%s::jsonb,%s)
                ON CONFLICT (capture_id) DO NOTHING""",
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
            db.commit()
        return metadata["capture_id"]

    def weather_capture(self, capture_id: str) -> tuple[dict, bytes] | None:
        with self.connection() as db:
            row = db.execute(
                "SELECT metadata_json::text AS metadata_json, raw_body, raw_sha256 FROM weather_captures WHERE capture_id=%s",
                (capture_id,),
            ).fetchone()
        if row is None:
            return None
        raw = bytes(row["raw_body"])
        if hashlib.sha256(raw).hexdigest() != row["raw_sha256"]:
            raise ValueError("La captura almacenada no coincide con su hash.")
        return load_json(row["metadata_json"]), raw

    def latest_weather_id(self, point_id: str, as_of: str) -> str | None:
        with self.connection() as db:
            row = db.execute(
                """SELECT capture_id FROM weather_captures
                WHERE point_id=%s AND nature='forecast' AND reference_time<=%s AND retrieved_at<=%s
                ORDER BY reference_time DESC, retrieved_at DESC, capture_id DESC LIMIT 1""",
                (point_id, as_of, as_of),
            ).fetchone()
        return row["capture_id"] if row else None

    def add_report(self, report: dict, *, received_at: str) -> dict:
        stored = {"report_id": "rep_" + uuid.uuid4().hex, "received_at": received_at, **report}
        with self.connection() as db:
            db.execute(
                """INSERT INTO citizen_reports
                (report_id, hazard, description, cell_id, reported_at, received_at, data_mode)
                VALUES (%(report_id)s,%(hazard)s,%(description)s,%(cell_id)s,%(reported_at)s,%(received_at)s,%(data_mode)s)""",
                stored,
            )
            db.commit()
        return stored

    def reports(
        self, mode: str, *, limit: int, cursor: str | None = None, hazard: str | None = None
    ) -> tuple[list[dict], str | None]:
        query = """SELECT report_id, hazard, cell_id, reported_at, received_at, review_status, data_mode
                   FROM citizen_reports WHERE data_mode=%s"""
        args: list = [mode]
        if hazard is not None:
            query += " AND hazard=%s"
            args.append(hazard)
        if cursor is not None:
            with self.connection() as db:
                anchor = db.execute(
                    "SELECT received_at FROM citizen_reports WHERE report_id=%s AND data_mode=%s",
                    (cursor, mode),
                ).fetchone()
            if anchor is None:
                raise ValueError("Cursor de reportes no válido para este modo.")
            query += " AND (received_at, report_id) < (%s, %s)"
            args.extend([anchor["received_at"], cursor])
        query += " ORDER BY received_at DESC, report_id DESC LIMIT %s"
        args.append(limit + 1)
        with self.connection() as db:
            rows = list(db.execute(query, args).fetchall())
        items = [dict(r) for r in rows[:limit]]
        for item in items:
            for k in ("reported_at", "received_at"):
                if not isinstance(item[k], str):
                    item[k] = iso(item[k])
        return items, rows[limit - 1]["report_id"] if len(rows) > limit else None

    def counts(self) -> dict:
        with self.connection() as db:
            risk_by_mode = {
                r["execution_mode"]: r["count"]
                for r in db.execute(
                    "SELECT execution_mode, COUNT(*)::int AS count FROM risk_snapshots GROUP BY execution_mode"
                ).fetchall()
            }
            report_by_mode = {
                r["data_mode"]: r["count"]
                for r in db.execute(
                    "SELECT data_mode, COUNT(*)::int AS count FROM citizen_reports GROUP BY data_mode"
                ).fetchall()
            }
            risk_n = db.execute("SELECT COUNT(*)::int AS n FROM risk_snapshots").fetchone()["n"]
            weather_n = db.execute("SELECT COUNT(*)::int AS n FROM weather_captures").fetchone()["n"]
            report_n = db.execute("SELECT COUNT(*)::int AS n FROM citizen_reports").fetchone()["n"]
            version = db.execute(
                "SELECT value FROM schema_meta WHERE key='schema_version'"
            ).fetchone()
        return {
            "risk_snapshots_by_mode": risk_by_mode,
            "risk_snapshots": risk_n,
            "weather_captures": weather_n,
            "citizen_reports": report_n,
            "citizen_reports_by_mode": report_by_mode,
            "database_schema_version": int(version["value"]) if version else 0,
            "backend": "postgresql",
        }


def iso_from_text(value: str) -> str:
    from .timeutil import instant

    return iso(instant(value))
