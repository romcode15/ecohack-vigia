"""Adaptador PostgreSQL (H09, Subfase B). Mismo contrato y comportamiento que SQLiteStore.

Cada operación abre una conexión corta y una transacción: encaja con el pooler de Supabase en modo
transacción. `prepare_threshold=None` evita sentencias preparadas, que ese modo no admite.
El SQL vive solo aquí; los endpoints usan el contrato `Storage`.
"""

from __future__ import annotations

import hashlib
import uuid
from contextlib import contextmanager
from datetime import datetime

from .contracts import validate_risk_cells
from .migrations import available
from .objects import ObjectStore
from .storage_errors import StorageUnavailable, SubmissionConflict, same_report
from .store import SnapshotConflict
from .timeutil import canonical, instant, iso


class SchemaNotReady(RuntimeError):
    pass


def _iso(value: datetime | None) -> str | None:
    return None if value is None else iso(value)


class PostgresStore:
    def __init__(self, url: str, objects: ObjectStore):
        self._url = url  # credenciales: nunca se muestran
        self.objects = objects

    def __repr__(self) -> str:
        return "PostgresStore(<url oculta>)"

    @contextmanager
    def _connect(self):
        import psycopg
        from psycopg.rows import dict_row

        try:
            with psycopg.connect(
                self._url, row_factory=dict_row, prepare_threshold=None, connect_timeout=10
            ) as connection:
                yield connection
        except psycopg.Error:
            raise StorageUnavailable("El almacenamiento PostgreSQL no está disponible.") from None

    def initialize(self) -> None:
        """Comprueba el esquema; no lo modifica. Migrar es una acción explícita."""
        expected = [version for version, _ in available()]
        with self._connect() as db:
            exists = db.execute("SELECT to_regclass('vigia.schema_migrations') AS t").fetchone()
            current = (
                [r["version"] for r in db.execute("SELECT version FROM vigia.schema_migrations")]
                if exists["t"]
                else []
            )
            if sorted(current) == expected:
                return
            # The old service requires marker 0006 until both the API and worker switch.
            # Accept only this release's transitional schemas, with both changes in place.
            missing = set(expected) - set(current)
            if (
                expected[-1] == "0008"
                and not (set(current) - set(expected))
                and missing <= {"0007", "0008"}
            ):
                constraint = db.execute(
                    "SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint "
                    "WHERE conrelid='vigia.citizen_reports'::regclass AND convalidated "
                    "AND conname='citizen_reports_hazard_check'"
                ).fetchone()
                required = (
                    "CHECK ((hazard = ANY (ARRAY['flood'::text, 'landslide'::text, 'road'::text, "
                    "'sinkhole'::text, 'other'::text])))"
                )
                column = db.execute(
                    "SELECT 1 FROM information_schema.columns WHERE table_schema='vigia' "
                    "AND table_name='citizen_reports' AND column_name='receipt_hash' "
                    "AND data_type='text' AND is_nullable='YES'"
                ).fetchone()
                if column and constraint and constraint["definition"] == required:
                    return
        if sorted(current) != expected:
            newer = sorted(set(current) - set(expected))
            if newer:
                raise SchemaNotReady(
                    "La base de datos pertenece a una versión posterior del backend."
                )
            raise SchemaNotReady(
                "Faltan migraciones en la base de datos. Aplícalas con npm.cmd run api:db:migrate."
            )

    # Instantáneas -----------------------------------------------------------------------------

    def import_risk(self, document: dict) -> str:
        validate_risk_cells(document)
        payload = canonical(document)
        digest = hashlib.sha256(payload.encode()).hexdigest()
        m = document["metadata"]
        with self._connect() as db:
            existing = db.execute(
                "SELECT payload_sha256 FROM vigia.risk_snapshots WHERE run_id = %s FOR UPDATE",
                (m["run_id"],),
            ).fetchone()
            if existing:
                if existing["payload_sha256"] != digest:
                    raise SnapshotConflict(
                        "El run_id ya existe con otros datos; usa una ejecución nueva."
                    )
                return m["run_id"]
            inserted = db.execute(
                "INSERT INTO vigia.risk_snapshots (run_id, execution_mode, hazard, horizon_hours,"
                " reference_time, payload_sha256, payload) VALUES (%s, %s, %s, %s, %s, %s, %s)"
                " ON CONFLICT (run_id) DO NOTHING RETURNING run_id",
                (
                    m["run_id"],
                    m["execution_mode"],
                    m["hazard"],
                    m["horizon_hours"],
                    instant(m["reference_time"]),
                    digest,
                    payload,
                ),
            ).fetchone()
            if inserted is None:
                # Un SELECT sobre una fila ausente no bloquea otra inserción. Tras esperar
                # el conflicto de la clave única, comprobar lo que realmente quedó guardado.
                row = db.execute(
                    "SELECT payload_sha256 FROM vigia.risk_snapshots WHERE run_id = %s",
                    (m["run_id"],),
                ).fetchone()
                if row["payload_sha256"] != digest:
                    raise SnapshotConflict("El run_id ya existe con otros datos.")
        return m["run_id"]

    def latest_risk(self, mode: str, hazard: str, horizon: int, as_of: str) -> dict | None:
        with self._connect() as db:
            row = db.execute(
                "SELECT payload, payload_sha256 FROM vigia.risk_snapshots"
                " WHERE execution_mode = %s AND hazard = %s AND horizon_hours = %s"
                " AND reference_time <= %s"
                " ORDER BY reference_time DESC, imported_at DESC, run_id DESC LIMIT 1",
                (mode, hazard, horizon, instant(as_of)),
            ).fetchone()
        if not row:
            return None
        document = row["payload"]
        if hashlib.sha256(canonical(document).encode()).hexdigest() != row["payload_sha256"]:
            raise ValueError("La instantánea almacenada no coincide con su hash.")
        return document

    # Meteorología -----------------------------------------------------------------------------

    def save_weather(self, metadata: dict, raw: bytes) -> str:
        digest = hashlib.sha256(raw).hexdigest()
        source = metadata["source"]
        if source["sha256"] != digest:
            raise ValueError("La captura no coincide con el hash declarado.")
        payload = canonical(metadata)
        with self._connect() as db:
            existing = db.execute(
                "SELECT metadata FROM vigia.weather_captures WHERE capture_id = %s FOR UPDATE",
                (metadata["capture_id"],),
            ).fetchone()
            if existing:
                if canonical(existing["metadata"]) != payload:
                    raise SnapshotConflict("La captura ya existe con otros metadatos.")
                return metadata["capture_id"]
            uri = self.objects.put(raw)  # antes de registrar: nunca una fila sin su original
            inserted = db.execute(
                "INSERT INTO vigia.weather_captures (capture_id, point_id, provider, product,"
                " model, nature, spatial, windows, reference_time, retrieved_at, issued_at,"
                " quality, raw_uri, raw_sha256, raw_bytes, metadata) VALUES (%s, %s, %s, %s, %s,"
                " %s, %s,"
                " %s, %s, %s, %s, %s, %s, %s, %s, %s)"
                " ON CONFLICT (capture_id) DO NOTHING RETURNING capture_id",
                (
                    metadata["capture_id"],
                    metadata["point"]["id"],
                    source["provider"],
                    source.get("variable", "precipitation"),
                    source.get("model"),
                    source["nature"],
                    canonical(
                        {"point": metadata["point"], "response_grid": metadata["response_grid"]}
                    ),
                    canonical(metadata["windows"]),
                    instant(metadata["reference_time"]),
                    instant(source["retrieved_at"]),
                    instant(source["issued_at"]) if source.get("issued_at") else None,
                    canonical(
                        {"availability_at_reference": source.get("availability_at_reference")}
                    ),
                    uri,
                    digest,
                    len(raw),
                    payload,
                ),
            ).fetchone()
            if inserted is None:
                row = db.execute(
                    "SELECT metadata FROM vigia.weather_captures WHERE capture_id = %s",
                    (metadata["capture_id"],),
                ).fetchone()
                if canonical(row["metadata"]) != payload:
                    raise SnapshotConflict("La captura ya existe con otros metadatos.")
        return metadata["capture_id"]

    def weather_capture(self, capture_id: str) -> tuple[dict, bytes] | None:
        with self._connect() as db:
            row = db.execute(
                "SELECT metadata, raw_uri, raw_sha256 FROM vigia.weather_captures"
                " WHERE capture_id = %s",
                (capture_id,),
            ).fetchone()
        if row is None:
            return None
        raw = self.objects.get(row["raw_uri"])
        if hashlib.sha256(raw).hexdigest() != row["raw_sha256"]:
            raise ValueError("La captura almacenada no coincide con su hash.")
        return row["metadata"], raw

    def latest_weather_id(self, point_id: str, as_of: str) -> str | None:
        moment = instant(as_of)
        with self._connect() as db:
            row = db.execute(
                "SELECT capture_id FROM vigia.weather_captures"
                " WHERE point_id = %s AND nature = 'forecast' AND reference_time <= %s"
                " AND retrieved_at <= %s"
                " ORDER BY reference_time DESC, retrieved_at DESC, capture_id DESC LIMIT 1",
                (point_id, moment, moment),
            ).fetchone()
        return row["capture_id"] if row else None

    # Reportes ---------------------------------------------------------------------------------

    def add_report(self, report: dict, *, received_at: str) -> dict:
        stored = {
            "report_id": "rep_" + uuid.uuid4().hex,
            "received_at": received_at,
            **report,
            "receipt_hash": report.get("receipt_hash"),
        }
        with self._connect() as db:
            inserted = db.execute(
                "INSERT INTO vigia.citizen_reports (report_id, hazard, description, cell_id,"
                " reported_at, received_at, data_mode, submission_key, receipt_hash)"
                " VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)"
                " ON CONFLICT (data_mode, submission_key) DO NOTHING RETURNING report_id",
                (
                    stored["report_id"],
                    stored["hazard"],
                    stored["description"],
                    stored["cell_id"],
                    instant(stored["reported_at"]),
                    instant(received_at),
                    stored["data_mode"],
                    stored.get("submission_key"),
                    stored.get("receipt_hash"),
                ),
            ).fetchone()
            if inserted is None:
                existing = db.execute(
                    "SELECT * FROM vigia.citizen_reports"
                    " WHERE data_mode = %s AND submission_key = %s",
                    (stored["data_mode"], stored["submission_key"]),
                ).fetchone()
                existing["reported_at"] = _iso(existing["reported_at"])
                existing["received_at"] = _iso(existing["received_at"])
                if not same_report(existing, stored):
                    raise SubmissionConflict("La clave de envío ya corresponde a otro reporte.")
                return existing
        return stored  # se devuelve solo tras el COMMIT del bloque anterior

    def reports(
        self, mode: str, *, limit: int, cursor: str | None = None, hazard: str | None = None
    ) -> tuple[list[dict], str | None]:
        # Proyección pública: sin descripción privada.
        query = (
            "SELECT report_id, hazard, cell_id, reported_at, received_at, review_status, data_mode"
            " FROM vigia.citizen_reports WHERE data_mode = %s"
        )
        args: list = [mode]
        if hazard is not None:
            query += " AND hazard = %s"
            args.append(hazard)
        with self._connect() as db:
            if cursor is not None:
                anchor = db.execute(
                    "SELECT received_at FROM vigia.citizen_reports"
                    " WHERE report_id = %s AND data_mode = %s",
                    (cursor, mode),
                ).fetchone()
                if anchor is None:
                    raise ValueError("Cursor de reportes no válido para este modo.")
                query += " AND (received_at, report_id) < (%s, %s)"
                args.extend([anchor["received_at"], cursor])
            query += " ORDER BY received_at DESC, report_id DESC LIMIT %s"
            args.append(limit + 1)
            rows = db.execute(query, args).fetchall()
        result = [
            {
                **row,
                "reported_at": _iso(row["reported_at"]),
                "received_at": _iso(row["received_at"]),
            }
            for row in rows
        ]
        return result[:limit], result[limit - 1]["report_id"] if len(result) > limit else None

    def counts(self) -> dict:
        with self._connect() as db:

            def scalar(sql: str) -> int:
                return db.execute(sql).fetchone()["n"]

            return {
                "risk_snapshots_by_mode": {
                    r["execution_mode"]: r["n"]
                    for r in db.execute(
                        "SELECT execution_mode, count(*) AS n FROM vigia.risk_snapshots"
                        " GROUP BY execution_mode"
                    )
                },
                "risk_snapshots": scalar("SELECT count(*) AS n FROM vigia.risk_snapshots"),
                "weather_captures": scalar("SELECT count(*) AS n FROM vigia.weather_captures"),
                "engine_runs": scalar("SELECT count(*) AS n FROM vigia.engine_runs"),
                "published_layers": scalar("SELECT count(*) AS n FROM vigia.run_outputs"),
                "pipeline_failures": scalar("SELECT count(*) AS n FROM vigia.pipeline_failures"),
                "dataset_exports": scalar("SELECT count(*) AS n FROM vigia.dataset_exports"),
                "citizen_reports": scalar("SELECT count(*) AS n FROM vigia.citizen_reports"),
                "citizen_reports_by_mode": {
                    r["data_mode"]: r["n"]
                    for r in db.execute(
                        "SELECT data_mode, count(*) AS n FROM vigia.citizen_reports"
                        " GROUP BY data_mode"
                    )
                },
                "database_schema_version": int(
                    db.execute("SELECT max(version) AS v FROM vigia.schema_migrations").fetchone()[
                        "v"
                    ]
                ),
            }
