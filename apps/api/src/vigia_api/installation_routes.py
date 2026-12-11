"""F2 routes: native capability or HttpOnly web cookie; no citizen account or push provider."""

import hmac
from typing import Literal

import h3
from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator, model_validator

from .governance import ControlError, Governance, digest
from .installations import Installations
from .report_territory import reporting_cells
from .timeutil import iso

router = APIRouter(prefix="/api/v1/installations", tags=["installations"])
COOKIE = "vigia_installation"
PENDING = "vigia_installation_pending"
COOKIE_PATH = "/api/v1"


class Enrollment(BaseModel):
    model_config = ConfigDict(extra="forbid")
    platform: Literal["android", "ios", "web"]
    consent: StrictBool
    consent_version: Literal["zones-v1"]

    @field_validator("consent")
    @classmethod
    def explicit_consent(cls, value):
        if not value:
            raise ValueError("La vinculación requiere tu autorización explícita.")
        return value


class Preferences(BaseModel):
    model_config = ConfigDict(extra="forbid")
    enabled: StrictBool
    preventive_24h: StrictBool
    yellow_24h: StrictBool
    updates: StrictBool

    @model_validator(mode="after")
    def consistent(self):
        if self.yellow_24h and not self.preventive_24h:
            raise ValueError("Amarillo de 24 h requiere avisos preventivos de 24 h.")
        return self


class SubscriptionChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int = Field(strict=True, ge=0)
    subscriptions: list[str] = Field(max_length=3)

    @field_validator("subscriptions")
    @classmethod
    def coarse_provincial_zones(cls, cells):
        if len(set(cells)) != len(cells) or any(
            not h3.is_valid_cell(cell)
            or h3.get_resolution(cell) != 7
            or cell not in reporting_cells()
            for cell in cells
        ):
            raise ValueError("Elige hasta tres zonas aproximadas distintas de la provincia.")
        return cells


class PreferenceChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int = Field(strict=True, ge=0)
    preferences: Preferences


def service(request):
    return Installations(request.app.state.store)


def clock(request):
    return iso(request.app.state.clock())


def origin_check(request, *, required=False):
    origin = request.headers.get("origin")
    allowed = {*request.app.state.settings.allowed_origins, str(request.base_url).rstrip("/")}
    if (required and not origin) or (origin and origin not in allowed):
        raise ControlError("invalid_origin", 403)


def tokens(request, *, writing=False):
    origin_check(request)
    rate(request, "installation-auth:" + (request.client.host if request.client else "unknown"))
    auth = request.headers.get("authorization")
    cookies = [request.cookies.get(PENDING, ""), request.cookies.get(COOKIE, "")]
    if auth:
        if any(cookies) or not auth.startswith("Bearer "):
            raise ControlError("installation_unauthorized", 401)
        return [auth[7:]]
    if writing:
        origin_check(request, required=True)
        csrf = request.headers.get("x-vigia-installation-csrf", "")
        cookies = [
            token
            for token in cookies
            if token and hmac.compare_digest(csrf, digest(token + "csrf"))
        ]
        if not cookies:
            raise ControlError("invalid_installation_csrf", 403)
    return cookies


def cookie(response, request, name, token):
    response.set_cookie(
        name,
        token,
        httponly=True,
        secure=request.url.scheme == "https"
        or request.app.state.settings.runtime_target == "remote",
        samesite="strict",
        max_age=30 * 86400,
        path=COOKIE_PATH,
    )


def web_state(response, request, state, token):
    if state["platform"] == "web":
        state = {**state, "csrf_token": digest(token + "csrf")}
        if not state["credential_pending"]:
            cookie(response, request, COOKIE, token)
            response.delete_cookie(PENDING, path=COOKIE_PATH)
    return state


def rate(request, bucket, maximum=120, seconds=300):
    Governance(request.app.state.store).limit(bucket, clock(request), maximum, seconds)


@router.post("", status_code=201)
def register(body: Enrollment, request: Request, response: Response):
    origin_check(request, required=body.platform == "web")
    rate(
        request,
        "installation-register:" + (request.client.host if request.client else "unknown"),
        20,
    )
    if body.platform == "web":
        try:
            state, token = service(request).state(tokens(request), clock(request))
            return web_state(response, request, state, token)
        except ControlError as error:
            if error.status != 401:
                raise
    state, token = service(request).register(body.platform, clock(request))
    if body.platform == "web":
        return web_state(response, request, state, token)
    return {**state, "credential": token}


@router.get("/me")
def me(request: Request, response: Response):
    state, token = service(request).state(tokens(request), clock(request))
    return web_state(response, request, state, token)


@router.put("/me/subscriptions")
def subscriptions(body: SubscriptionChange, request: Request, response: Response):
    selected = tokens(request, writing=True)
    rate(
        request, "installation-write:" + digest(selected[0]) if selected else "installation-invalid"
    )
    state = service(request).replace(
        selected, clock(request), body.version, subscriptions=body.subscriptions
    )
    return web_state(response, request, state, selected[0])


@router.put("/me/preferences")
def preferences(body: PreferenceChange, request: Request, response: Response):
    selected = tokens(request, writing=True)
    rate(
        request, "installation-write:" + digest(selected[0]) if selected else "installation-invalid"
    )
    state = service(request).replace(
        selected, clock(request), body.version, preferences=body.preferences.model_dump()
    )
    return web_state(response, request, state, selected[0])


@router.delete("/me", status_code=204)
def revoke(request: Request, response: Response):
    service(request).revoke(tokens(request, writing=True), clock(request))
    for name in (COOKIE, PENDING):
        response.delete_cookie(name, path=COOKIE_PATH)


@router.post("/me/credential/rotate")
def rotate(request: Request, response: Response):
    selected = tokens(request, writing=True)
    state, _ = service(request).state(selected, clock(request))
    fresh = service(request).rotate(selected, clock(request))
    if state["platform"] == "web":
        cookie(response, request, PENDING, fresh)
        return {"confirmation_required": True}
    return {"confirmation_required": True, "credential": fresh}


@router.post("/me/credential/confirm", status_code=204)
def confirm(request: Request, response: Response):
    token = service(request).confirm(tokens(request, writing=True), clock(request))
    if not request.headers.get("authorization"):
        cookie(response, request, COOKIE, token)
        response.delete_cookie(PENDING, path=COOKIE_PATH)
