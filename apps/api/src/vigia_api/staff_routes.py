"""Sesiones de gestión: solo cuentas precreadas, sin registro público privilegiado."""

import hmac
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator

from .governance import ControlError, Governance, digest
from .timeutil import iso

router = APIRouter()
COOKIE = "vigia_staff_session"
PREFIX = "/api/v1/staff"
ASSETS = Path(__file__).with_name("admin_ui")


class Login(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str = Field(min_length=3, max_length=40)
    password: str = Field(min_length=1, max_length=128)


class CreateModerator(Login):
    password: str = Field(min_length=12, max_length=128)


class Active(BaseModel):
    model_config = ConfigDict(extra="forbid")
    active: bool


class Decision(BaseModel):
    model_config = ConfigDict(extra="forbid")
    decision: Literal["approved", "rejected", "withdrawn"]
    reason: str = Field(min_length=3, max_length=500, pattern=r"\S")
    version: int = Field(ge=0)

    @field_validator("reason")
    @classmethod
    def meaningful_reason(cls, value):
        value = value.strip()
        if len(value) < 3:
            raise ValueError("Indica un motivo de al menos tres caracteres.")
        return value


def controls(request: Request):
    return Governance(request.app.state.store)


def now(request: Request):
    return iso(request.app.state.clock())


def origin_check(request: Request):
    origin = request.headers.get("origin")
    if origin and origin != str(request.base_url).rstrip("/"):
        raise ControlError("invalid_origin", 403)


def session(request: Request):
    token = request.cookies.get(COOKIE, "")
    user = controls(request).authenticate(token, now(request))
    if request.method != "GET":
        origin_check(request)
        if not hmac.compare_digest(request.headers.get("x-vigia-csrf", ""), digest(token + "csrf")):
            raise ControlError("invalid_csrf", 403)
    return user


CurrentUser = Annotated[dict, Depends(session)]


def admin(user: CurrentUser):
    if user["role"] != "admin":
        raise ControlError("forbidden", 403)
    return user


AdminUser = Annotated[dict, Depends(admin)]


@router.get("/admin", include_in_schema=False)
def panel():
    return FileResponse(
        ASSETS / "index.html",
        headers={
            "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; "
            "frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
            "Referrer-Policy": "no-referrer",
        },
    )


@router.get("/admin/{asset}", include_in_schema=False)
def asset_file(asset: Literal["app.js", "style.css"]):
    return FileResponse(ASSETS / asset)


@router.post(PREFIX + "/login")
def login(body: Login, request: Request, response: Response):
    origin_check(request)
    token, user = controls(request).login(
        body.username,
        body.password,
        now(request),
        request.client.host if request.client else "unknown",
    )
    response.set_cookie(
        COOKIE,
        token,
        httponly=True,
        secure=request.url.scheme == "https",
        samesite="strict",
        max_age=28800,
        path=PREFIX,
    )
    return {"user": user, "csrf_token": digest(token + "csrf")}


@router.get(PREFIX + "/me")
def me(request: Request, user: CurrentUser):
    return {"user": user, "csrf_token": digest(request.cookies[COOKIE] + "csrf")}


@router.post(PREFIX + "/logout")
def logout(request: Request, response: Response, user: CurrentUser):
    controls(request).logout(request.cookies[COOKIE])
    response.delete_cookie(COOKIE, path=PREFIX)
    return {"status": "logged_out"}


@router.get(PREFIX + "/users")
def users(request: Request, user: AdminUser):
    return {"users": controls(request).users()}


@router.post(PREFIX + "/users", status_code=201)
def create_moderator(body: CreateModerator, request: Request, user: AdminUser):
    return controls(request).create_user(
        body.username, body.password, now(request), actor=user["user_id"]
    )


@router.post(PREFIX + "/users/{user_id}/active")
def active(user_id: str, body: Active, request: Request, user: AdminUser):
    controls(request).set_active(user_id, body.active, user["user_id"], now(request))
    return {"status": "updated"}


@router.get(PREFIX + "/reports")
def reports(
    request: Request,
    user: CurrentUser,
    status: Literal["pending", "approved", "rejected", "withdrawn"] = "pending",
    data_mode: Literal["real", "demonstration"] = "real",
):
    return {"reports": controls(request).queue(status, data_mode), "limit": 100}


@router.post(PREFIX + "/reports/{report_id}/decision")
def decide(report_id: str, body: Decision, request: Request, user: CurrentUser):
    controls(request).decide(
        report_id,
        body.decision,
        body.reason.strip(),
        user["user_id"],
        now(request),
        version=body.version,
    )
    return {"status": body.decision}


@router.get(PREFIX + "/reports/{report_id}/audit")
def audit(report_id: str, request: Request, user: CurrentUser):
    return {"events": controls(request).audit(report_id)}
