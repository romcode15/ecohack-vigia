"Versioned private inbox, using the installation authorization/CSRF boundary from F2."

from typing import Annotated

from fastapi import APIRouter, Path, Query, Request

from .alert_repository import AlertRepository
from .installation_routes import clock, tokens

router = APIRouter(prefix="/api/v1/alerts", tags=["alerts"])


@router.get("")
def history(
    request: Request, limit: Annotated[int, Query(ge=1, le=50)] = 20, cursor: str | None = None
):
    return AlertRepository(request.app.state.store).page(
        tokens(request), clock(request), limit, cursor
    )


@router.get("/active")
def active(request: Request):
    if not request.headers.get("authorization") and not any(
        request.cookies.get(c) for c in ("vigia_installation", "vigia_installation_pending")
    ):
        # Preserve the old anonymous disabled response; it never exposes private alerts.
        return {
            "alerts": [],
            "generated_at": clock(request),
            "source": "risk_snapshot",
            "emission_status": "not_enabled",
            "push_enabled": False,
            "notice": (
                "Vincula tus zonas para consultar avisos privados. La lista "
                "vacía no evalúa peligro."
            ),
        }
    return AlertRepository(request.app.state.store).page(
        tokens(request), clock(request), 50, active=True
    )


EventId = Annotated[str, Path(pattern=r"^evt_[a-f0-9]{32}$")]


@router.get("/{event_id}")
def detail(event_id: EventId, request: Request):
    return AlertRepository(request.app.state.store).detail(
        tokens(request), clock(request), event_id
    )


@router.post("/{event_id}/open")
def opened(event_id: EventId, request: Request):
    return AlertRepository(request.app.state.store).detail(
        tokens(request, writing=True), clock(request), event_id, opened=True
    )
