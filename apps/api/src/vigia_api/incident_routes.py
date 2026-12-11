"""Explicit staff permission/coordination plus privacy-preserving public incident views."""

from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Path, Query, Request
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StrictBool, field_validator

from .governance import ControlError
from .incidents import Incidents, active_coordination, public_view
from .staff_routes import AdminUser, CurrentUser, now
from .timeutil import iso

router = APIRouter(tags=["incidents"])
PREFIX = "/api/v1/staff"
IncidentId = Annotated[str, Path(pattern=r"^inc_[a-f0-9]{32}$")]
ReportId = Annotated[str, Path(pattern=r"^rep_[a-f0-9]{32}$")]


class Permission(BaseModel):
    model_config = ConfigDict(extra="forbid")
    enabled: StrictBool


class Operation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    request_key: UUID
    version: int = Field(strict=True, ge=0)


class Coordination(Operation):
    active: StrictBool
    minutes: int = Field(default=60, strict=True, ge=1, le=480)


class Evidence(BaseModel):
    model_config = ConfigDict(extra="forbid")
    at: AwareDatetime
    source: Literal[
        "reporter_confirmation", "staff_observation", "official_document", "other_document"
    ]
    reference: str = Field(min_length=3, max_length=300, pattern=r"\S")
    notes: str = Field(min_length=3, max_length=1000, pattern=r"\S")


class Review(Operation):
    effect: Literal["road_closed", "bridge_impassable", "active_overflow"]
    evidence: Evidence
    reason: str = Field(min_length=3, max_length=500, pattern=r"\S")

    @field_validator("reason")
    @classmethod
    def trimmed_reason(cls, value):
        if len(value.strip()) < 3:
            raise ValueError("Indica el motivo de la revisión.")
        return value.strip()


class Attention(Operation):
    attention: Literal["pending", "in_progress", "resolved"]
    reason: str = Field(min_length=3, max_length=500, pattern=r"\S")


def service(request):
    return Incidents(request.app.state.store)


@router.get(PREFIX + "/incident-permissions")
def permissions(request: Request, user: CurrentUser):
    return service(request).permissions(user["user_id"])


@router.put(PREFIX + "/users/{user_id}/incident-review")
def grant(user_id: str, body: Permission, request: Request, user: AdminUser):
    return service(request).grant(user["user_id"], user_id, body.enabled, now(request))


@router.get(PREFIX + "/coordination")
def coordination(request: Request, user: CurrentUser):
    with service(request).control.transaction() as q:
        return active_coordination(q, now(request))


@router.put(PREFIX + "/coordination")
def set_coordination(body: Coordination, request: Request, user: AdminUser):
    return service(request).coordination(
        user["user_id"], body.model_dump(mode="json"), now(request)
    )


@router.get(PREFIX + "/reports/{report_id}/incident")
def for_report(report_id: ReportId, request: Request, user: CurrentUser):
    return service(request).for_report(user["user_id"], report_id, now(request))


@router.post(PREFIX + "/reports/{report_id}/incident-review")
def review(report_id: ReportId, body: Review, request: Request, user: CurrentUser):
    data = body.model_dump(mode="json")
    data["evidence"]["at"] = iso(body.evidence.at)
    if request.app.state.settings.channel == "publico":
        with service(request).control.transaction() as q:
            report = q(
                "SELECT data_mode FROM @citizen_reports WHERE report_id=?", (report_id,)
            ).fetchone()
            if report and report["data_mode"] != "real":
                raise ControlError("public_real_reports_only", 422)
    return service(request).review(user["user_id"], report_id, data, now(request))


@router.get(PREFIX + "/incidents/{incident_id}")
def detail(incident_id: IncidentId, request: Request, user: CurrentUser):
    return service(request).private_detail(user["user_id"], incident_id, now(request))


@router.post(PREFIX + "/incidents/{incident_id}/attention")
def attention(incident_id: IncidentId, body: Attention, request: Request, user: CurrentUser):
    return service(request).attention(
        user["user_id"], incident_id, body.model_dump(mode="json"), now(request)
    )


@router.get("/api/v1/incidents/coordination")
def public_coordination(request: Request):
    with service(request).control.transaction() as q:
        return {
            "schema_version": "incidents-1",
            **active_coordination(q, now(request)),
            "notice": (
                "La coordinación solo indica disponibilidad de revisión"
                + " de reportes; la prevención continúa de forma "
                + "independiente."
            ),
        }


@router.get("/api/v1/incidents")
def public_list(
    request: Request, limit: Annotated[int, Query(ge=1, le=100)] = 30, cursor: str | None = None
):
    with service(request).control.transaction() as q:
        extra, args = "", []
        if cursor:
            pivot = q(
                "SELECT i.incident_id,i.reviewed_at FROM @incidents i "
                "JOIN @report_publications p USING(report_id) WHERE i.incident_id=? "
                "AND i.data_mode='real' AND i.review_state='accepted' AND p.status='approved'",
                (cursor,),
            ).fetchone()
            if not pivot:
                raise ControlError("invalid_incident_cursor")
            extra = " AND (i.reviewed_at<? OR (i.reviewed_at=? AND i.incident_id<?))"
            args = [pivot["reviewed_at"], pivot["reviewed_at"], cursor]
        rows = q(
            "SELECT i.* FROM @incidents i JOIN @report_publications p USING(report_id) "
            "WHERE i.data_mode='real' AND i.review_state='accepted' AND p.status='approved'"
            + extra
            + " ORDER BY i.reviewed_at DESC,i.incident_id DESC LIMIT ?",
            (*args, limit + 1),
        ).fetchall()
        return {
            "schema_version": "incidents-1",
            "incidents": [public_view(q, r, now(request)) for r in rows[:limit]],
            "next_cursor": rows[limit - 1]["incident_id"] if len(rows) > limit else None,
            "coordination": active_coordination(q, now(request)),
            "generated_at": now(request),
        }


@router.get("/api/v1/incidents/{incident_id}")
def public_detail(incident_id: IncidentId, request: Request):
    with service(request).control.transaction() as q:
        row = q(
            "SELECT * FROM @incidents WHERE incident_id=? AND data_mode='real'", (incident_id,)
        ).fetchone()
        value = public_view(q, row, now(request)) if row else None
        if value is None:
            raise ControlError("incident_not_found", 404)
        return {"schema_version": "incidents-1", "incident": value, "generated_at": now(request)}
