"""OSM topology inspection. Candidate junctions require geographic review."""

from __future__ import annotations

import hashlib
import re
from contextlib import nullcontext
from pathlib import Path

import httpx

from .config import REPO_ROOT
from .timeutil import canonical, iso, load_json, utc_now


def confluence_candidates(body: dict) -> list[dict]:
    ways = [item for item in body.get("elements", []) if item.get("type") == "way"]
    damas = [way for way in ways if re.search("damas", way.get("tags", {}).get("name", ""), re.I)]
    toachi = [way for way in ways if re.search("toachi", way.get("tags", {}).get("name", ""), re.I)]
    found = {}
    for tributary in damas:
        for receiver in toachi:
            shared = set(tributary.get("nodes", [])) & set(receiver.get("nodes", []))
            for node_id in shared:
                index = tributary["nodes"].index(node_id)
                geometry = tributary.get("geometry", [])
                if index >= len(geometry) or not geometry[index]:
                    continue
                item = found.setdefault(
                    node_id,
                    {
                        "osm_node_id": node_id,
                        "latitude": geometry[index]["lat"],
                        "longitude": geometry[index]["lon"],
                        "damas_way_ids": [],
                        "toachi_way_ids": [],
                        "status": "candidate_from_osm_topology_not_verified_outlet",
                    },
                )
                if tributary["id"] not in item["damas_way_ids"]:
                    item["damas_way_ids"].append(tributary["id"])
                if receiver["id"] not in item["toachi_way_ids"]:
                    item["toachi_way_ids"].append(receiver["id"])
    return sorted(found.values(), key=lambda item: item["osm_node_id"])


def inspect_drainage(
    *, client: httpx.Client | None = None, evidence_root: Path | None = None
) -> dict:
    config = load_json((REPO_ROOT / "data/pilot/terrain-screening.json").read_bytes())
    west, south, east, north = config["bounds_wgs84"]
    query = (
        '[out:json][timeout:25];way["waterway"~"^(river|stream)$"]'
        '["name"~"Damas|Toachi|Alluriqu",i]'
        f"({south},{west},{north},{east});out geom;"
    )
    url = "https://overpass.private.coffee/api/interpreter"
    context = (
        nullcontext(client)
        if client is not None
        else httpx.Client(
            timeout=40, follow_redirects=False, headers={"User-Agent": "Vigia-research/0.1"}
        )
    )
    with context as active:
        response = active.get(url, params={"data": query})
    retrieved = utc_now()
    root = evidence_root or REPO_ROOT / "data/evidence/drainage"
    folder = root / retrieved.strftime("%Y-%m-%dT%H-%M-%S.%fZ")
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "response.txt").write_bytes(response.content)
    attempt = {
        "retrieved_at": iso(retrieved),
        "source_url": str(response.url),
        "query": query,
        "http_status": response.status_code,
        "content_type": response.headers.get("content-type"),
        "sha256": hashlib.sha256(response.content).hexdigest(),
        "status": "rejected",
    }
    (folder / "attempt.json").write_text(canonical(attempt) + "\n", encoding="utf-8")
    response.raise_for_status()
    try:
        body = load_json(response.content)
        if not isinstance(body, dict):
            raise ValueError("La respuesta JSON no es un objeto OSM.")
    except ValueError as error:
        raise ValueError(
            "La fuente no devolvió JSON utilizable; intento conservado en " + str(folder)
        ) from error
    if body.get("remark"):
        raise ValueError("Overpass no entregó una respuesta completa: " + body["remark"])
    if not isinstance(body.get("elements"), list):
        raise ValueError("La respuesta no contiene elementos OSM.")
    report = {
        "retrieved_at": iso(retrieved),
        "source_url": str(response.url),
        "query": query,
        "sha256": hashlib.sha256(response.content).hexdigest(),
        "osm_timestamp": body.get("osm3s", {}).get("timestamp_osm_base"),
        "attribution": "© OpenStreetMap contributors; ODbL",
        "license_url": "https://www.openstreetmap.org/copyright",
        "purpose": "Inspección de cauces con nombre en una envolvente exploratoria.",
        "bounds_wgs84": config["bounds_wgs84"],
        "ways": [
            {
                "id": item["id"],
                "name": item.get("tags", {}).get("name"),
                "waterway": item.get("tags", {}).get("waterway"),
            }
            for item in body["elements"]
            if item.get("type") == "way"
        ],
        "outlet_candidates": confluence_candidates(body),
        "outlet_verified": False,
        "catchment_delineated": False,
        "limitations": [
            "La conectividad OSM es una pista de revisión, no verificación en terreno.",
            "Se consultaron cauces con nombres concretos; no es una red completa de drenaje.",
            "Contrastar el punto con el DEM y otras fuentes antes de delimitar.",
        ],
    }
    (folder / "inspection.json").write_text(canonical(report) + "\n", encoding="utf-8")
    attempt["status"] = "accepted_for_inspection_not_verified_outlet"
    (folder / "attempt.json").write_text(canonical(attempt) + "\n", encoding="utf-8")
    return report
