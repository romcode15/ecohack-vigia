"""Read the reviewed build selection without loading geoprocessing libraries."""

from hashlib import sha256
from typing import Literal

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from .config import REPO_ROOT
from .timeutil import load_json

router = APIRouter()


@router.get(
    "/api/v1/terrain/{pilot_id}/{layer}",
    response_class=Response,
    responses={200: {"content": {"application/geo+json": {}}}},
)
def terrain_layer(pilot_id: str, layer: Literal["basin", "streams"]):
    catalog = load_json((REPO_ROOT / "data/pilot/candidates.json").read_bytes())
    pilot = next((p for p in catalog["candidates"] if p["id"] == pilot_id), None)
    if pilot is None:
        raise HTTPException(404, detail={"code": "pilot_not_found"})
    if not pilot.get("terrain_manifest"):
        raise HTTPException(503, detail={"code": "terrain_not_available"})
    manifest_path = REPO_ROOT / pilot["terrain_manifest"]
    path = manifest_path.parent / f"{layer}.geojson"
    try:
        manifest = load_json(manifest_path.read_bytes())
        raw = path.read_bytes()
        checksum = sha256(raw).hexdigest()
        if (
            manifest["pilot_id"] != pilot_id
            or manifest["status"] != "exploratory_pending_local_review"
            or manifest["operational_risk"] is not False
            or manifest["files"][path.relative_to(REPO_ROOT).as_posix()] != checksum
        ):
            raise ValueError("El producto territorial difiere del registro.")
    except (KeyError, ValueError, OSError, TypeError) as exc:
        raise HTTPException(503, detail={"code": "terrain_artifact_unusable"}) from exc
    return Response(raw, media_type="application/geo+json", headers={"X-Source-SHA256": checksum})
