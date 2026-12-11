"""Private device receipts. They do not identify a person or publish report contents."""

import hmac
import re
import secrets
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, ConfigDict

from .governance import ControlError, Governance, digest
from .installation_routes import origin_check
from .timeutil import iso

router = APIRouter(prefix="/api/v1/reports", tags=["report receipts"])
COOKIE = "vigia_report_receipt"
PATH = "/api/v1/reports"
TOKEN = re.compile(r"rpt_[A-Za-z0-9_-]{43}")
REASONS = {
    "sexual": "Contenido sexual explícito.",
    "hate_harassment": "Contenido de odio o acoso dirigido.",
    "spam": "Publicidad o contenido no relacionado con el reporte.",
    "personal_data": "Incluye datos personales que no deben publicarse.",
    "off_topic": "No corresponde al alcance de los reportes de Vigía.",
    "ambiguous": "El contenido necesita revisión adicional.",
    "context_sensitive": "El contenido necesita revisión adicional.",
}


class ReceiptEnrollment(BaseModel):
    model_config = ConfigDict(extra="forbid")
    platform: Literal["web", "android", "ios"]


def receipt_token(request, *, required=False, writing=False):
    origin_check(request)
    auth = request.headers.get("authorization")
    token = request.cookies.get(COOKIE, "")
    if auth:
        if token or not auth.startswith("Bearer ") or not TOKEN.fullmatch(auth[7:]):
            raise ControlError("report_receipt_unauthorized", 401)
        return auth[7:]
    if not TOKEN.fullmatch(token):
        if required:
            raise ControlError("report_receipt_unauthorized", 401)
        return None
    if writing:
        csrf = request.headers.get("x-vigia-report-csrf", "")
        if not hmac.compare_digest(csrf, digest(token + "csrf")):
            if required:
                raise ControlError("invalid_report_receipt_csrf", 403)
            return None  # Legacy anonymous clients can still submit without receipt ownership.
        origin_check(request, required=True)
    return token


def date(value):
    return iso(value) if isinstance(value, datetime) else value


class ReportReceipts:
    def __init__(self, store):
        self.control = Governance(store)

    def mine(self, token, now):
        cutoff = iso(now - timedelta(days=30))
        with self.control.transaction() as q:
            rows = q(
                "SELECT r.report_id,r.hazard,r.cell_id,r.received_at,p.status,p.version,"
                "p.reason,p.decided_at FROM @citizen_reports r "
                "LEFT JOIN @report_publications p ON p.report_id=r.report_id "
                "WHERE r.receipt_hash=? AND r.data_mode='real' AND r.received_at>? "
                "ORDER BY r.received_at DESC,r.report_id DESC LIMIT 50",
                (digest(token), cutoff),
            ).fetchall()
        result = []
        for row in rows:
            status = row["status"] or "pending"
            # Staff audit notes remain private. Only closed, reviewed reason labels reach authors.
            codes = list(dict.fromkeys(str(row["reason"] or "").split(",")))
            reason = " ".join(REASONS[c] for c in codes if c in REASONS)
            if status in {"rejected", "withdrawn"} and not reason:
                reason = "El contenido fue rechazado o retirado tras revisión."
            result.append(
                {
                    "report_id": row["report_id"],
                    "hazard": row["hazard"],
                    "cell_id": row["cell_id"],
                    "received_at": date(row["received_at"]),
                    "publication_status": status,
                    "version": row["version"] or 0,
                    "decided_at": date(row["decided_at"]),
                    "reason": reason if status in {"rejected", "withdrawn"} else "",
                }
            )
        return {
            "schema_version": "report-receipts-1",
            "reports": result,
            "generated_at": iso(now),
            "retention_days": 30,
        }

    def forget(self, token):
        with self.control.transaction() as q:
            q(
                "UPDATE @citizen_reports SET receipt_hash=NULL WHERE receipt_hash=?",
                (digest(token),),
            )


@router.post("/receipt")
def enroll(body: ReceiptEnrollment, request: Request, response: Response):
    origin_check(request, required=body.platform == "web")
    now = request.app.state.clock()
    Governance(request.app.state.store).limit(
        "receipt-enroll:" + (request.client.host if request.client else "unknown"), iso(now), 30
    )
    token = receipt_token(request) or "rpt_" + secrets.token_urlsafe(32)
    response.headers["Cache-Control"] = "private, no-store"
    if body.platform == "web":
        if request.headers.get("authorization"):
            raise ControlError("report_receipt_unauthorized", 401)
        response.set_cookie(
            COOKIE,
            token,
            httponly=True,
            samesite="strict",
            path=PATH,
            max_age=30 * 86400,
            secure=request.url.scheme == "https"
            or request.app.state.settings.runtime_target == "remote",
        )
        return {"schema_version": "report-receipt-1", "csrf_token": digest(token + "csrf")}
    if request.cookies.get(COOKIE):
        raise ControlError("report_receipt_unauthorized", 401)
    return {"schema_version": "report-receipt-1", "credential": token}


@router.get("/mine")
def mine(request: Request, response: Response):
    token = receipt_token(request, required=True)
    now = request.app.state.clock()
    Governance(request.app.state.store).limit("receipt-read:" + digest(token), iso(now), 120)
    response.headers["Cache-Control"] = "private, no-store"
    return ReportReceipts(request.app.state.store).mine(token, now)


@router.delete("/receipt", status_code=204)
def forget(request: Request, response: Response):
    token = receipt_token(request, required=True, writing=True)
    ReportReceipts(request.app.state.store).forget(token)
    response.delete_cookie(COOKIE, path=PATH)
    response.headers["Cache-Control"] = "private, no-store"
