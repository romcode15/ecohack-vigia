"""Exploratory phase-2 engine. Each invocation publishes an isolated dated replay."""

from __future__ import annotations

from collections import Counter
from datetime import timedelta
from uuid import uuid4

import h3
import numpy as np
import pyflwdir
import rasterio
from pyproj import Transformer

from .basin_weather import basin_weather
from .config import REPO_ROOT
from .contracts import validate_risk_cells
from .operational import NATURE, NOTICE, live_context
from .terrain_build import digest, save_json
from .timeutil import instant, iso, load_json, utc_now

DESIGN = REPO_ROOT / "data/pilot/index-design.v0.1.json"
OPERATIONAL_DESIGN = REPO_ROOT / "data/pilot/index-design.operational.v0.1.json"
REPLAYS = REPO_ROOT / "data/evidence/preventive"


def rain_factor(windows, horizon, rules):
    keys = ("antecedent_24h", "antecedent_72h", f"forecast_{horizon}h")
    a, b, f = [windows.get(k, {}).get("total_mm") for k in keys]
    if any(v is None or not np.isfinite(v) or v < 0 for v in (a, b, f)) or b < a:
        return None
    scales = [
        rules["antecedent_24h_scale_mm"],
        rules["antecedent_prior_48h_scale_mm"],
        rules["forecast_scale_mm"][str(horizon)],
    ]
    return float(np.dot(rules["rain_weights"], np.clip(np.array([a, b - a, f]) / scales, 0, 1)))


def laplacian(dem, dx, dy):
    padded = np.pad(dem.astype(float), 1, constant_values=np.nan)
    return (padded[1:-1, 2:] + padded[1:-1, :-2] - 2 * dem) / dx**2 + (
        padded[2:, 1:-1] + padded[:-2, 1:-1] - 2 * dem
    ) / dy**2


def terrain_units(inputs, meta, rules):
    run = meta["run_id"]
    rasters = {}
    for name in ("dem", "d8", "slope", "hand-1km2", "channels"):
        key = f"data/terrain/derived/{run}/{name}.tif"
        path = REPO_ROOT / key
        if not path.exists():
            path = REPO_ROOT / "data/evidence/preventive-terrain" / run / path.name
        if digest(path) != meta["files"][key]:
            raise ValueError("Ráster modificado: " + name)
        with rasterio.open(path) as src:
            rasters[name] = src.read(1, masked=True).astype(float).filled(np.nan)
            grid, crs = src.transform, src.crs
    dem = rasters["dem"]
    to_metric = Transformer.from_crs(4326, crs, always_xy=True).transform
    to_wgs = Transformer.from_crs(crs, 4326, always_xy=True).transform
    owners = np.full(dem.shape, -1, dtype=int)
    for reach in inputs["reaches"]:
        coords = np.array(reach["geometry"]["coordinates"])
        xs, ys = to_metric(coords[:, 0], coords[:, 1])
        rows, cols = rasterio.transform.rowcol(grid, xs, ys)
        # A shared confluence belongs to the downstream segment.
        end = len(rows) if rasters["d8"][rows[-1], cols[-1]] == 0 else len(rows) - 1
        owners[rows[:end], cols[:end]] = reach["section_pixel"]
    if not np.array_equal(owners >= 0, rasters["channels"] == 1):
        raise ValueError("La propiedad de los píxeles de cauce no coincide con la red HAND.")
    flow = pyflwdir.from_array(
        np.nan_to_num(rasters["d8"], nan=247).astype("uint8"), ftype="d8", transform=grid
    )
    for idx in flow.idxs_seq:
        if owners.flat[idx] < 0:
            owners.flat[idx] = owners.flat[flow.idxs_ds[idx]]
    rows, cols = np.nonzero(np.isfinite(dem))
    x, y = grid * (cols + 0.5, rows + 0.5)
    lon, lat = to_wgs(x, y)
    zones = np.array([h3.latlng_to_cell(y, x, 8) for x, y in zip(lon, lat, strict=True)])
    curve = laplacian(dem, grid.a, abs(grid.e))
    slope = rasters["slope"]
    ws, wc = rules["landslide_terrain_weights"]
    landslide = ws * np.clip(slope / rules["slope_scale_degrees"], 0, 1) + wc * np.clip(
        curve / rules["convergence_scale_per_m"], 0, 1
    )
    landslide[slope < rules["minimum_landslide_slope_degrees"]] = np.nan
    flood = np.exp(-rasters["hand-1km2"] / rules["hand_decay_m"])
    reach_map = {r["section_pixel"]: r for r in inputs["reaches"]}
    units = {}
    for zone, local in inputs["local_zones"].items():
        mask = zones == zone
        rr, cc = rows[mask], cols[mask]
        if not np.isclose(len(rr) * abs(grid.a * grid.e) / 1e6, local["pilot_area_km2"]):
            raise ValueError("Diferencia entre cobertura de lluvia y terreno.")
        ring = [[x, y] for y, x in h3.cell_to_boundary(zone)]
        # Count centres on the same aligned grid, including those outside the basin.
        xx, yy = to_metric(*np.array(ring).T)
        ri, ci = rasterio.transform.rowcol(grid, xx, yy)
        r, c = np.mgrid[min(ri) - 1 : max(ri) + 2, min(ci) - 1 : max(ci) + 2]
        x, y = grid * (c.ravel() + 0.5, r.ravel() + 0.5)
        lon, lat = to_wgs(x, y)
        total = sum(h3.latlng_to_cell(y, x, 8) == zone for x, y in zip(lon, lat, strict=True))
        slopes = landslide[rr, cc]
        ls = np.isfinite(slopes)
        local_units = []
        if ls.any():
            local_units.append(
                (local["grid"], slopes[ls], inputs["grids"][local["grid"]]["windows"])
            )
        river_units = []
        ids = owners[rr, cc]
        for rid in np.unique(ids):
            reach = reach_map[int(rid)]
            if reach["osm_within_90m_fraction"] >= rules["minimum_reach_osm_fraction"]:
                river_units.append(
                    (str(rid), flood[rr[ids == rid], cc[ids == rid]], reach["windows"])
                )
        units[zone] = (ring + [ring[0]], total, {"landslide": local_units, "flood": river_units})
    return units


def estimate(parts, total, horizon, rules, hazard):
    details = []
    for unit, pixels, windows in parts:
        rain = rain_factor(windows, horizon, rules)
        if rain is not None:
            terrain = float(np.percentile(pixels, rules["percentile_within_unit"]))
            details.append(
                {
                    "unit": unit,
                    "pixels": len(pixels),
                    "terrain": terrain,
                    "rain": rain,
                    "score": round(100 * terrain * rain, 2),
                }
            )
    count = sum(d["pixels"] for d in details)
    if not 0 <= count <= total or total == 0:
        raise ValueError("Cobertura territorial inconsistente.")
    if count:
        value = max(d["score"] for d in details)
        level = (
            "high"
            if value >= rules["red_from"]
            else "moderate"
            if value >= rules["yellow_from"]
            else "low"
        )
        status = "complete" if count == total else "partial"
        reasons = [] if count == total else ["incomplete_coverage"]
    else:
        value, level, status = None, "unknown", "unavailable"
        reasons = [
            "missing_rainfall"
            if parts
            else "unresolved_drainage"
            if hazard == "flood"
            else "unsupported_terrain"
        ]
    return (
        value,
        level,
        {"status": status, "valid_area_fraction": count / total, "reason_codes": reasons},
        details,
    )


def build_indices(folder=None, *, execution_mode="historical_replay"):
    rules = load_json(
        (OPERATIONAL_DESIGN if execution_mode == "operational" else DESIGN).read_bytes()
    )
    if folder is None and execution_mode == "operational":
        raise ValueError("El motor operativo requiere una captura nueva explícita del worker.")
    folder = folder or REPO_ROOT / rules["capture"]
    basin_weather(folder)
    return render_indices(folder, rules, execution_mode=execution_mode)


def render_indices(folder, rules, *, execution_mode="historical_replay"):
    if execution_mode not in {"historical_replay", "operational"}:
        raise ValueError("Modo del motor no admitido.")
    inputs = load_json((folder / "inputs.json").read_bytes())
    terrain_file = REPO_ROOT / "data/evidence/hydrology" / inputs["terrain_run"] / "manifest.json"
    terrain = load_json(terrain_file.read_bytes())
    capture = load_json((folder / "capture.json").read_bytes())
    units = terrain_units(inputs, terrain, rules)
    now = utc_now()
    context = live_context(capture, now) if execution_mode == "operational" else None
    run = now.strftime("%Y%m%dT%H%M%S%fZ")
    ref = instant(inputs["reference_time"])
    sources = [
        {
            "id": sid,
            "provider": provider,
            "nature": nature,
            "uri": "urn:sha256:" + digest(path),
            "retrieved_at": date,
            "issued_at": None,
        }
        for sid, provider, nature, path, date in [
            (
                "terrain",
                "Copernicus GLO-30 y cartografía OSM, H03A",
                "terrain_model",
                terrain_file,
                terrain["started_at"],
            ),
            (
                "weather",
                capture.get("provider_label", "Open-Meteo ECMWF IFS, captura H04B"),
                NATURE if context else "captured_model_series",
                folder / "inputs.json",
                max(b["retrieved_at"] for b in capture["batches"]),
            ),
        ]
    ]
    REPLAYS.mkdir(parents=True, exist_ok=True)
    summary = {}
    staging = REPO_ROOT / "tmp"
    staging.mkdir(parents=True, exist_ok=True)
    out = staging / ("preventive-" + run + "-" + uuid4().hex)
    out.mkdir()
    for hazard in ("flood", "landslide"):
        for horizon in (6, 24):
            name = f"{hazard}-{horizon}h"
            features = []
            trace = {}
            for zone, (ring, total, parts) in units.items():
                value, level, quality, detail = estimate(
                    parts[hazard], total, horizon, rules, hazard
                )
                ids = [d["unit"] for d in detail]
                hydro = (
                    {
                        "reach_ids": ids,
                        "catchment_ids": ["upstream-" + i for i in ids],
                        "upstream_data_complete": True,
                    }
                    if hazard == "flood" and ids
                    else None
                )
                props = {
                    "label": "Damas · " + zone,
                    "subscription_cell": h3.cell_to_parent(zone, 7),
                    "index": value,
                    "level": level,
                    "quality": quality,
                    "source_ids": ["terrain", "weather"],
                    "hydrology": hydro,
                    "last_known": None,
                    "calculated_at": iso(now) if detail else None,
                    "valid_from": iso(ref) if detail else None,
                    "valid_until": context["valid_until"]
                    if context and detail
                    else iso(ref + timedelta(hours=min(rules["valid_hours"], horizon)))
                    if detail
                    else None,
                }
                trace[zone] = {"hex_pixels": total, "units": detail}
                features.append(
                    {
                        "type": "Feature",
                        "id": zone,
                        "properties": props,
                        "geometry": {"type": "Polygon", "coordinates": [ring]},
                    }
                )
            metadata = {
                "schema_version": "0.1.3" if context else "0.1.2",
                "run_id": run + "-" + name,
                "execution_mode": execution_mode,
                "notice": NOTICE
                if context
                else capture.get("replay_notice")
                or (
                    "Reconstrucción exploratoria. Parámetros provisionales y emisión meteorológica "
                    "desconocida. Disponibilidad a la hora de referencia sin verificar."
                ),
                "hazard": hazard,
                "horizon_hours": horizon,
                "reference_time": iso(ref),
                "generated_at": iso(now),
                "forecast_window": {
                    "start": iso(ref),
                    "end": iso(ref + timedelta(hours=horizon)),
                },
                "h3_resolution": 8,
                "model_version": "damas-pixel-v1",
                "parameters": {"version": rules["version"], "provisional": True},
                "sources": sources,
            }
            if context:
                metadata["operational_context"] = context
            doc = validate_risk_cells(
                {"type": "FeatureCollection", "metadata": metadata, "features": features}
            )
            save_json(out / (name + ".geojson"), doc)
            save_json(out / (name + ".trace.json"), trace)
            summary[name] = dict(Counter(f["properties"]["level"] for f in features))
    save_json(out / "design.json", rules)
    save_json(
        out / "manifest.json",
        {
            "run": run,
            "results": summary,
            "terrain_run": inputs["terrain_run"],
            "input_sha256": digest(folder / "inputs.json"),
            "design_sha256": digest(out / "design.json"),
            "files": {p.name: digest(p) for p in out.iterdir()},
        },
    )
    out.rename(REPLAYS / run)
    return {"run": run, "results": summary}
