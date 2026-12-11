from __future__ import annotations

import re
import sqlite3
from collections import Counter
from collections.abc import Callable
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from hashlib import sha256
from typing import Annotated, Literal
from uuid import UUID

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator

from .alert_routes import router as alert_router
from .config import REPO_ROOT, Settings
from .contracts import RISK_SCHEMA, ContractError, validate_risk_cells
from .governance import ControlError, Governance, digest
from .incident_routes import router as incident_router
from .installation_routes import router as installation_router
from .objects import ObjectIntegrityError
from .report_receipts import receipt_token
from .report_receipts import router as receipt_router
from .report_territory import reporting_cells, reporting_territory
from .staff_routes import router as staff_router
from .storage import Storage, open_storage
from .storage_errors import StorageUnavailable, SubmissionConflict
from .terrain_routes import router as terrain_router
from .timeutil import iso, load_json, utc_now
from .weather import capture_view, get_point, points


def seed_demo(store: Storage) -> list[str]:
    documents = [
        load_json(path.read_bytes())
        for path in sorted((REPO_ROOT / "fixtures/risk-cells").glob("*.demo.geojson"))
    ]
    if len(documents) != 4 or any(d["metadata"]["execution_mode"] != "demo" for d in documents):
        raise ValueError("Se requieren los cuatro ejemplos canónicos en modo demo.")
    for document in documents:
        validate_risk_cells(document)
    return [store.import_risk(document) for document in documents]


class CitizenReport(BaseModel):
    """Reporte anónimo de texto; publicación moderada separada de verificación, sin fotos."""

    model_config = ConfigDict(extra="forbid")
    hazard: Literal["flood", "landslide", "road", "sinkhole", "other"]
    description: str = Field(min_length=1, max_length=500)
    cell_id: str = Field(pattern=r"^[0-9a-f]{15}$")
    data_mode: Literal["real", "demonstration"]
    reported_at: AwareDatetime
    submission_key: UUID | None = None

    @field_validator("cell_id")
    @classmethod
    def within_province(cls, value: str) -> str:
        if value not in reporting_cells():
            raise ValueError("Elige una zona de reporte dentro de Santo Domingo de los Tsáchilas.")
        return value

    @field_validator("description")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("La descripción no puede estar vacía.")
        return value


def risk_query(
    request: Request, hazard: Literal["flood", "landslide"], horizon_hours: str
) -> tuple[str, int]:
    counts = Counter(key for key, _ in request.query_params.multi_items())
    if counts != {"hazard": 1, "horizon_hours": 1} or request.query_params["horizon_hours"] not in {
        "6",
        "24",
    }:
        raise HTTPException(
            400,
            detail={
                "code": "invalid_query",
                "message": "Se requieren hazard y horizon_hours sin campos extra ni duplicados.",
            },
        )
    return hazard, int(horizon_hours)


def create_app(
    settings: Settings | None = None, *, clock: Callable[[], datetime] = utc_now
) -> FastAPI:
    config = settings or Settings.from_env()
    store = open_storage(config)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        store.initialize()
        if config.risk_mode == "demo":
            seed_demo(store)
        yield

    app = FastAPI(
        title="Vigía API",
        version="0.1.0",
        lifespan=lifespan,
        description="Integración local con motor exploratorio del Damas y reportes provinciales.",
    )
    app.state.store = store
    app.state.settings = config
    app.state.clock = clock

    @app.exception_handler(ControlError)
    async def control_error(request: Request, error: ControlError):
        return JSONResponse(status_code=error.status, content={"detail": {"code": error.code}})

    @app.exception_handler(StorageUnavailable)
    @app.exception_handler(ObjectIntegrityError)
    async def storage_unavailable(request: Request, error: StorageUnavailable):
        return JSONResponse(
            status_code=503,
            content={
                "detail": {
                    "code": "storage_unavailable",
                    "message": "El almacenamiento no está disponible. Intenta nuevamente.",
                }
            },
        )

    @app.exception_handler(SubmissionConflict)
    async def submission_conflict(request: Request, error: SubmissionConflict):
        return JSONResponse(status_code=409, content={"detail": {"code": "submission_conflict"}})

    app.include_router(terrain_router)
    app.include_router(staff_router)
    app.include_router(installation_router)
    app.include_router(incident_router)
    app.include_router(alert_router)
    app.include_router(receipt_router)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(config.allowed_origins),
        allow_methods=["GET", "HEAD", "POST", "PUT", "DELETE"],
        allow_headers=[
            "Content-Type",
            "Authorization",
            "X-Vigia-Installation-CSRF",
            "X-Vigia-Report-CSRF",
        ],
        allow_credentials=True,
        expose_headers=["X-Vigia-Execution-Mode", "X-Source-SHA256"],
    )

    @app.middleware("http")
    async def response_headers(request: Request, call_next):
        if request.method in {"POST", "PUT", "PATCH"}:
            # Rechazar también cuerpos chunked; no registrar su contenido.
            raw = bytearray()
            async for chunk in request.stream():
                raw.extend(chunk)
                if len(raw) > 8192:
                    return JSONResponse(
                        status_code=413, content={"detail": {"code": "body_too_large"}}
                    )
            request._body = bytes(raw)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Vigia-Channel"] = config.channel
        return response

    @app.get("/health")
    def health():
        return {
            "status": "ok",
            "service": "vigia-fastapi",
            "risk_mode": config.risk_mode,
            "channel": config.channel,
            "risk_engine_implemented": bool(
                config.database_url and config.risk_mode == "operational"
            ),
            **store.counts(),
        }

    @app.get("/api/v1/status")
    def status():
        return {
            "service": "vigia-fastapi",
            "checked_at": iso(clock()),
            "channel": config.channel,
            "runtime_target": config.runtime_target,
            "code_revision": config.code_revision,
            "risk_mode": config.risk_mode,
            "storage": store.counts(),
            "capabilities": {
                "weather_capture": True,
                "risk_snapshot_storage": True,
                "terrain_risk_engine": bool(
                    config.database_url and config.risk_mode == "operational"
                ),
                "operational_risk_publication": bool(
                    config.database_url and config.risk_mode == "operational"
                ),
                "exploratory_risk_replay": True,
                "notifications": False,
                "installation_subscriptions": True,
                "citizen_reports": True,
                "staff_moderation": True,
                "report_photos": False,
                "active_alerts": True,
                "private_alert_inbox": True,
                "reviewed_incidents": True,
                "report_map": True,
                "scheduled_updates": False,
                "hourly_replay_worker_available": True,
            },
            "pilot": load_json((REPO_ROOT / "data/pilot/candidates.json").read_bytes()),
        }

    @app.get("/api/v1/pipeline/status")
    def pipeline_status_view():
        from .pipeline_status import pipeline_status

        return pipeline_status(store, config, clock())

    @app.get("/ready")
    def ready():
        try:
            store.counts()
        except sqlite3.Error:
            raise StorageUnavailable("El almacenamiento no está disponible.") from None
        pipeline = pipeline_status_view()
        operational_ready = pipeline["fresh"] and pipeline["execution_mode"] == "operational"
        return JSONResponse(
            status_code=200 if operational_ready else 503,
            content={
                "api": "ready",
                "database": "reachable",
                "pipeline": pipeline,
                "ready_for": "operational_prevention" if operational_ready else "reports_only",
            },
        )

    @app.post("/api/v1/reports", status_code=201)
    def create_report(report: CitizenReport, request: Request):
        now = clock()
        if config.channel == "publico" and report.data_mode != "real":
            raise HTTPException(422, detail={"code": "public_real_reports_only"})
        if config.risk_mode == "demo" and report.data_mode != "demonstration":
            raise HTTPException(
                422,
                detail={
                    "code": "demo_reports_only",
                    "message": "Este servidor solo acepta demostraciones.",
                },
            )
        if report.reported_at > now + timedelta(minutes=5):
            raise HTTPException(
                422,
                detail={"code": "report_in_future", "message": "La fecha del reporte es futura."},
            )
        governance = Governance(store)
        owner_token = receipt_token(request, writing=True) if report.data_mode == "real" else None
        if report.data_mode == "real":
            governance.limit(
                "report:" + (request.client.host if request.client else "unknown"), iso(now), 30
            )
        stored = store.add_report(
            {
                "hazard": report.hazard,
                "description": report.description,
                "cell_id": report.cell_id,
                "reported_at": iso(report.reported_at),
                "data_mode": report.data_mode,
                "submission_key": str(report.submission_key) if report.submission_key else None,
                "receipt_hash": digest(owner_token) if owner_token else None,
            },
            received_at=iso(now),
        )
        governance.ensure(stored["report_id"])
        return {
            "report_id": stored["report_id"],
            "status": "received",
            "data_mode": stored["data_mode"],
            "publication_status": governance.publication_state(stored["report_id"])
            if stored["data_mode"] == "real"
            else "demonstration",
            **(
                {"receipt_tracking": stored.get("receipt_hash") == digest(owner_token)}
                if owner_token
                else {}
            ),
        }

    @app.get("/api/v1/report-zones")
    def report_zones():
        return JSONResponse(reporting_territory(), media_type="application/geo+json")

    @app.get("/api/v1/reports")
    def reports(
        data_mode: Literal["real", "demonstration"],
        limit: Annotated[int, Field(ge=1, le=200)] = 100,
        cursor: str | None = None,
        hazard: Literal["flood", "landslide", "road", "sinkhole", "other"] | None = None,
        categories_version: Annotated[int, Field(ge=1, le=2)] = 1,
    ):
        if config.channel == "publico" and data_mode != "real":
            raise HTTPException(422, detail={"code": "public_real_reports_only"})
        if config.risk_mode == "demo" and data_mode != "demonstration":
            raise HTTPException(422, detail={"code": "demo_reports_only"})
        try:
            rows, next_cursor = Governance(store).public_reports(
                data_mode,
                limit,
                cursor,
                hazard,
                as_of=iso(clock()),
                legacy_public_categories=categories_version == 1 and hazard is None,
            )
        except ValueError as error:
            raise HTTPException(400, detail={"code": "invalid_report_cursor"}) from error
        from .incidents import active_coordination

        with Governance(store).transaction() as q:
            coordination = active_coordination(q, iso(clock()))
        return {
            "reports": rows,
            "next_cursor": next_cursor,
            "data_mode": data_mode,
            "generated_at": iso(clock()),
            "review_available": True,
            "coordination": coordination,
        }

    @app.get("/contracts/risk-cells.schema.json")
    def contract():
        return JSONResponse(RISK_SCHEMA, media_type="application/schema+json")

    @app.get("/api/v1/pilot/latest-replay")
    def latest_pilot_replay():
        from .refresh import latest

        if config.database_url:
            from .publication import latest_publication

            result = latest_publication(store, clock(), execution_mode="historical_replay")
        else:
            result = latest(config.database, clock())
        if result is None:
            raise HTTPException(503, detail={"code": "pilot_cycle_missing_or_expired"})
        return result

    @app.get("/api/v1/risk/current")
    def current_risk():
        from .publication import latest_publication

        result = (
            latest_publication(store, clock(), execution_mode="operational")
            if (config.database_url and config.risk_mode == "operational")
            else None
        )
        if result is None:
            raise HTTPException(503, detail={"code": "operational_publication_missing_or_expired"})
        return result

    @app.get("/api/v1/publications/{run}/risk-cells")
    def operational_layer(run: str, query: Annotated[tuple[str, int], Depends(risk_query)]):
        from .publication import read_layer

        if (
            not config.database_url
            or config.risk_mode != "operational"
            or not re.fullmatch(r"[0-9]{8}T[0-9]{12}Z", run)
        ):
            raise HTTPException(404, detail={"code": "operational_publication_not_found"})
        raw = read_layer(store, run, *query, execution_mode="operational", as_of=clock())
        if raw is None:
            raise HTTPException(404, detail={"code": "operational_publication_not_found"})
        return Response(
            raw,
            media_type="application/geo+json",
            headers={
                "X-Vigia-Execution-Mode": "operational",
                "X-Vigia-Run": run,
            },
        )

    @app.get("/api/v1/replays/{run}/risk-cells")
    def replay(run: str, query: Annotated[tuple[str, int], Depends(risk_query)]):
        if not re.fullmatch(r"[0-9]{8}T[0-9]{12}Z", run):
            raise HTTPException(404, detail={"code": "replay_not_found"})
        if config.database_url:
            from .publication import read_layer

            raw = read_layer(store, run, *query, execution_mode="historical_replay")
            if raw is None:
                raise HTTPException(404, detail={"code": "replay_not_found"})
            return Response(
                raw,
                media_type="application/geo+json",
                headers={"X-Vigia-Execution-Mode": "historical_replay"},
            )
        folder = REPO_ROOT / "data/evidence/preventive" / run
        if not (folder / "manifest.json").is_file():
            raise HTTPException(404, detail={"code": "replay_not_found"})
        hazard, horizon = query
        name = f"{hazard}-{horizon}h.geojson"
        try:
            manifest = load_json((folder / "manifest.json").read_bytes())
            raw = (folder / name).read_bytes()
            if manifest["run"] != run or sha256(raw).hexdigest() != manifest["files"][name]:
                raise ValueError("Hash de reconstrucción incorrecto.")
            meta = validate_risk_cells(load_json(raw))["metadata"]
            if (meta["execution_mode"], meta["hazard"], meta["horizon_hours"]) != (
                "historical_replay",
                hazard,
                horizon,
            ):
                raise ValueError("Metadatos de reconstrucción inconsistentes.")
        except (ValueError, OSError, KeyError) as error:
            raise HTTPException(503, detail={"code": "replay_unusable"}) from error
        return Response(
            raw,
            media_type="application/geo+json",
            headers={"X-Vigia-Execution-Mode": "historical_replay"},
        )

    @app.get(
        "/api/v1/risk-cells",
        response_class=JSONResponse,
        responses={
            200: {"content": {"application/geo+json": {"schema": {"type": "object"}}}},
            503: {"description": "No hay una estimación utilizable para la combinación."},
        },
    )
    def risk_cells(query: Annotated[tuple[str, int], Depends(risk_query)]):
        hazard, horizon = query
        now = clock()
        if config.database_url and config.risk_mode == "operational":
            descriptor = current_risk()
            return operational_layer(descriptor["run"], query)
        document = store.latest_risk(config.risk_mode, hazard, horizon, iso(now))
        if document is None:
            raise HTTPException(
                503,
                detail={
                    "code": "risk_not_ready",
                    "message": "Todavía no hay una ejecución del motor para esta combinación.",
                    "risk_mode": config.risk_mode,
                },
            )
        try:
            # Fixed demo snapshots are checked on their own clock; the UI labels that clock.
            validate_risk_cells(document, as_of=now if config.risk_mode == "operational" else None)
        except ContractError as error:
            raise HTTPException(
                503,
                detail={
                    "code": "risk_snapshot_unusable",
                    "message": "La última instantánea está vencida o no cumple el contrato.",
                },
            ) from error
        return JSONResponse(
            document,
            media_type="application/geo+json",
            headers={"X-Vigia-Execution-Mode": config.risk_mode},
        )

    @app.get("/api/v1/weather/points")
    def weather_points():
        return {"points": points(), "notice": "Puntos exploratorios; no son estaciones ni cuencas."}

    def read_capture(capture_id: str):
        found = store.weather_capture(capture_id)
        if found is None:
            raise HTTPException(404, detail={"code": "capture_not_found"})
        return found

    @app.get("/api/v1/weather/points/{point_id}/latest")
    def latest_weather(point_id: str):
        try:
            get_point(point_id)
        except ValueError as error:
            raise HTTPException(404, detail={"code": "point_not_found"}) from error
        now = clock()
        capture_id = store.latest_weather_id(point_id, iso(now))
        if capture_id is None:
            raise HTTPException(
                404,
                detail={
                    "code": "weather_not_captured",
                    "message": "El punto aún no tiene una captura operativa almacenada.",
                },
            )
        metadata, _ = read_capture(capture_id)
        return capture_view(metadata, now=now, max_age_minutes=config.weather_max_age_minutes)

    @app.get("/api/v1/weather/captures/{capture_id}")
    def weather_capture(capture_id: str):
        metadata, _ = read_capture(capture_id)
        return capture_view(metadata, now=clock(), max_age_minutes=config.weather_max_age_minutes)

    @app.get("/api/v1/weather/captures/{capture_id}/raw")
    def raw_weather(capture_id: str):
        metadata, raw = read_capture(capture_id)
        return Response(
            raw,
            media_type="application/json",
            headers={"X-Source-SHA256": metadata["source"]["sha256"]},
        )

    return app
