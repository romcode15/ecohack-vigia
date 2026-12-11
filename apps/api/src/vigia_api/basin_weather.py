"""Manual phase-1 capture and offline reconstruction for the pinned Damas terrain."""

from __future__ import annotations

import hashlib
import math
import re
from collections import Counter
from datetime import timedelta
from pathlib import Path

import h3
import httpx
import numpy as np
import pyflwdir
import rasterio
from pyproj import Transformer
from shapely.geometry import LineString, shape
from shapely.ops import transform, unary_union

from .config import REPO_ROOT
from .terrain_build import digest, save_json
from .timeutil import canonical, instant, iso, load_json, utc_now
from .weather import MODEL, OPEN_METEO_URL, rainfall_window

WINDOWS = {
    "antecedent_24h": (-24, 0),
    "antecedent_72h": (-72, 0),
    "forecast_6h": (0, 6),
    "forecast_24h": (0, 24),
}


def load_terrain():
    catalog = load_json((REPO_ROOT / "data/pilot/candidates.json").read_bytes())
    pilot = next(p for p in catalog["candidates"] if p["id"] == "damas-alluriquin")
    manifest_path = REPO_ROOT / pilot["terrain_manifest"]
    meta = load_json(manifest_path.read_bytes())
    folder = REPO_ROOT / "data/terrain/derived" / meta["run_id"]
    paths = [
        folder / "d8.tif",
        folder / "upstream-area.tif",
        manifest_path.with_name("streams.geojson"),
    ]
    for i, path in enumerate(paths):
        key = path.relative_to(REPO_ROOT).as_posix()
        if i < 2 and not path.exists():
            paths[i] = (
                REPO_ROOT / "data/evidence/basin-weather/terrain" / meta["run_id"] / path.name
            )
        if digest(paths[i]) != meta["files"][key]:
            raise ValueError(f"El archivo territorial difiere del manifiesto: {key}")
    with rasterio.open(paths[0]) as src:
        d8, grid, crs = src.read(1), src.transform, src.crs
        valid = d8 != src.nodata
    with rasterio.open(paths[1]) as src:
        upstream = src.read(1)
    lonlat = Transformer.from_crs(crs, 4326, always_xy=True).transform
    metric = Transformer.from_crs(4326, crs, always_xy=True).transform
    rows, cols = np.nonzero(valid)
    lon, lat = lonlat(grid.c + (cols + 0.5) * grid.a, grid.f + (rows + 0.5) * grid.e)
    cells = np.full(d8.shape, "", dtype="U15")
    cells[rows, cols] = [h3.latlng_to_cell(y, x, 8) for x, y in zip(lon, lat, strict=True)]
    counts = Counter(cells[valid].tolist())
    flow = pyflwdir.from_array(d8, ftype="d8", transform=grid, latlon=False)
    osm_path = REPO_ROOT / meta["plan"]["osm_body"]
    if digest(osm_path) != meta["inputs"]["osm"]["sha256"]:
        raise ValueError("La referencia de cauces OSM cambió.")
    osm = unary_union(
        [
            transform(metric, LineString([(p["lon"], p["lat"]) for p in w["geometry"]]))
            for w in load_json(osm_path.read_bytes())["elements"]
            if w["type"] == "way"
        ]
    )
    reaches = []
    pixel_km2 = abs(grid.a * grid.e) / 1e6
    for feature in load_json(paths[2].read_bytes())["features"]:
        line = transform(metric, shape(feature["geometry"]))
        # The final vertex may be shared with a sibling. Stop before that confluence.
        end = rasterio.transform.rowcol(grid, *line.coords[-1])
        section = end if d8[end] == 0 else rasterio.transform.rowcol(grid, *line.coords[-2])
        idx = int(np.ravel_multi_index(section, d8.shape))
        mask = flow.basins(idxs=np.array([idx])) == 1
        count = int(mask.sum())
        if not np.isclose(count * pixel_km2, upstream[section]) or not np.all(valid[mask]):
            raise ValueError("El área aportante no coincide con el drenaje conservado.")
        distances = [line.interpolate(d).distance(osm) for d in np.arange(0, line.length, 30)]
        reaches.append(
            {
                "section_pixel": idx,
                "section_wgs84": list(lonlat(*(grid * (section[1] + 0.5, section[0] + 0.5)))),
                "geometry": feature["geometry"],
                "osm_within_90m_fraction": float(np.mean(np.array(distances) <= 90)),
                "review": "pending_local_review",
                "counts": Counter(cells[mask].tolist()),
            }
        )
    if len({r["section_pixel"] for r in reaches}) != len(reaches):
        raise ValueError("Secciones duplicadas en los tramos.")
    return meta["run_id"], counts, pixel_km2, reaches


def capture(folder, zones, terrain_id):
    now = utc_now()
    record = {
        "product": "open-meteo-forecast-api",
        "capture_started_at": iso(now),
        "terrain_run": terrain_id,
        "reference_time": iso(now.replace(minute=0, second=0, microsecond=0)),
        "model": MODEL,
        "nature": "forecast_model_precipitation",
        "issued_at": None,
        "batches": [],
    }
    with httpx.Client(timeout=60) as client:
        for start in range(0, len(zones), 24):
            batch = zones[start : start + 24]
            centres = [h3.cell_to_latlng(z) for z in batch]
            params = {
                "latitude": ",".join(f"{y:.7f}" for y, x in centres),
                "longitude": ",".join(f"{x:.7f}" for y, x in centres),
                "elevation": ",".join(["nan"] * len(batch)),
                "models": MODEL,
                "cell_selection": "nearest",
                "timezone": "GMT",
                "hourly": "precipitation",
                "past_hours": 73,
                "forecast_hours": 48,
            }
            r = client.get(OPEN_METEO_URL, params=params)
            r.raise_for_status()
            path = folder / f"batch-{start}.json"
            path.write_bytes(r.content)
            record["batches"].append(
                {
                    "file": path.name,
                    "zones": batch,
                    "url": str(r.url),
                    "retrieved_at": iso(utc_now()),
                    "sha256": digest(path),
                }
            )
    save_json(folder / "capture.json", record)
    return record


def read_grids(folder, record):
    ref = instant(record["reference_time"])
    zones, grids, series = {}, {}, {}
    for batch in record["batches"]:
        path = folder / batch["file"]
        if digest(path) != batch["sha256"]:
            raise ValueError("Cambió el contenido de un lote meteorológico.")
        data = load_json(path.read_bytes())
        bodies = data if isinstance(data, list) else [data]
        for i, (zone, body) in enumerate(zip(batch["zones"], bodies, strict=True)):
            if zone in zones or body.get("location_id", 0) != i:
                raise ValueError("Respuesta desordenada o zona consultada dos veces.")
            lat, lon = body["latitude"], body["longitude"]
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                raise ValueError("Centro meteorológico inválido.")
            key = f"{lat},{lon}"
            windows = {
                name: rainfall_window(
                    body, iso(ref + timedelta(hours=a)), iso(ref + timedelta(hours=b))
                )
                for name, (a, b) in WINDOWS.items()
            }
            signature = hashlib.sha256(canonical(body["hourly"]).encode()).hexdigest()
            if key in series and series[key] != signature:
                raise ValueError("Una misma celda devolvió series diferentes entre consultas.")
            series[key] = signature
            grids[key] = {"latitude": lat, "longitude": lon, "windows": windows}
            zones[zone] = key
    return zones, grids


def weighted(counts, zones, grids, pixel_km2):
    pixels = Counter()
    for zone, n in counts.items():
        pixels[zones[zone]] += n
    total = sum(pixels.values())
    weights = {key: n / total for key, n in pixels.items()}
    values = {}
    for name in WINDOWS:
        available = {
            k: w for k, w in weights.items() if grids[k]["windows"][name]["total_mm"] is not None
        }
        complete = len(available) == len(weights)
        values[name] = {
            "coverage_fraction": sum(available.values()),
            "total_mm": round(
                sum(w * grids[k]["windows"][name]["total_mm"] for k, w in available.items()), 6
            )
            if complete
            else None,
        }
    return {
        "area_km2": total * pixel_km2,
        "grid_weights": weights,
        "grid_area_km2": {k: n * pixel_km2 for k, n in pixels.items()},
        "windows": values,
    }


def reconstruction_difference(actual, expected, path="inputs"):
    """Compare replay values; only inverse-projected section coordinates allow roundoff."""
    if isinstance(actual, dict) and isinstance(expected, dict):
        if actual.keys() != expected.keys():
            return path + ": different fields"
        for key in actual:
            difference = reconstruction_difference(actual[key], expected[key], path + "." + key)
            if difference:
                return difference
    elif isinstance(actual, list) and isinstance(expected, list):
        if len(actual) != len(expected):
            return path + ": different lengths"
        for i, (a, b) in enumerate(zip(actual, expected, strict=True)):
            difference = reconstruction_difference(a, b, f"{path}[{i}]")
            if difference:
                return difference
    elif canonical(actual) != canonical(expected):
        if (
            re.fullmatch(r"inputs\.reaches\[\d+\]\.section_wgs84\[[01]\]", path)
            and type(actual) is float
            and type(expected) is float
            and math.isclose(actual, expected, rel_tol=0, abs_tol=1e-12)
        ):
            # PROJ platform roundoff: < 0.12 micrometres, versus 30 m terrain pixels.
            return None
        if isinstance(actual, (int, float)) and isinstance(expected, (int, float)):
            return f"{path}: {actual!r} != {expected!r}"
        return path + ": different values"
    return None


def basin_weather(replay: Path | None = None):
    terrain_id, counts, pixel_km2, reaches = load_terrain()
    if replay is None:
        folder = REPO_ROOT / "data/evidence/basin-weather" / utc_now().strftime("%Y%m%dT%H%M%S%fZ")
        folder.mkdir(parents=True, exist_ok=False)
        record = capture(folder, sorted(counts), terrain_id)
    else:
        folder = replay
        record = load_json((folder / "capture.json").read_bytes())
    if record["terrain_run"] != terrain_id or record["model"] != MODEL:
        raise ValueError("La captura pertenece a otro terreno o modelo.")
    zones, grids = read_grids(folder, record)
    if set(zones) != set(counts):
        raise ValueError("Faltan zonas en la captura o sobran puntos ajenos al piloto.")
    for reach in reaches:
        reach.update(weighted(reach.pop("counts"), zones, grids, pixel_km2))
    result = {
        "status": "exploratory_inputs",
        "terrain_run": terrain_id,
        "reference_time": record["reference_time"],
        "source_capture_sha256": digest(folder / "capture.json"),
        "grids": grids,
        "assignment": (
            "nearest model cell queried at each H3 resolution 8 centre; "
            "DEM pixel centres assigned to H3"
        ),
        "local_zones": {
            z: {"grid": zones[z], "pilot_area_km2": n * pixel_km2} for z, n in counts.items()
        },
        "basin": weighted(counts, zones, grids, pixel_km2),
        "reaches": reaches,
    }
    output = folder / "inputs.json"
    if replay is None:
        save_json(output, result)
    elif canonical(result) != canonical(load_json(output.read_bytes())):
        difference = reconstruction_difference(result, load_json(output.read_bytes()))
        if difference:
            raise ValueError("La reconstrucción difiere del dataset guardado: " + difference)
    return {
        "dataset": str(output),
        "zones": len(zones),
        "grids": len(grids),
        "reaches": len(reaches),
        "basin": result["basin"],
    }
