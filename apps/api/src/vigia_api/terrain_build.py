"""Build and audit the exploratory Damas terrain products from captured inputs."""

from __future__ import annotations

import hashlib
import platform
import time
from importlib.metadata import version

import numpy as np
import pyflwdir
import rasterio
from pyproj import Transformer
from shapely import orient_polygons
from shapely.geometry import Point, mapping, shape
from shapely.ops import transform as project
from shapely.ops import unary_union

from .config import REPO_ROOT
from .hydrology import (
    NODATA,
    basin_polygon,
    connected_hand,
    derive_flow,
    load_projected_dem,
    projected_lines,
    quality_checks,
    snap_to_tributary,
    trace_tributary,
)
from .timeutil import canonical, iso, load_json, utc_now

EXTENSION = REPO_ROOT / "data/pilot/hydrology-domain-check.v0.2.json"
ATTRIBUTION = (
    "produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and "
    "Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; "
    "all rights reserved."
)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def save_json(path, obj):
    path.write_text(canonical(obj) + "\n", encoding="utf-8")


def grid_products(folder, plan, dem, grid, filled, directions, area, mask, outlet):
    """Write clipped GeoTIFFs on a common grid. Nodata is explicit for every band."""
    rows, cols = np.nonzero(mask)
    window = np.s_[rows.min() : rows.max() + 1, cols.min() : cols.max() + 1]
    cropped_grid = grid * rasterio.Affine.translation(int(cols.min()), int(rows.min()))
    cropped_mask = mask[window]

    def write(name, values, unit, nodata=NODATA, dtype="float32"):
        pixels = np.where(cropped_mask, values[window], nodata).astype(dtype)
        with rasterio.open(
            folder / (name + ".tif"),
            "w",
            driver="GTiff",
            height=pixels.shape[0],
            width=pixels.shape[1],
            count=1,
            dtype=dtype,
            crs=plan["crs"],
            transform=cropped_grid,
            nodata=nodata,
            compress="deflate",
        ) as dst:
            dst.write(pixels, 1)
            dst.set_band_unit(1, unit)
            dst.update_tags(source=ATTRIBUTION, status="exploratory")

    # End the local graph at the selected control section for HAND and vectorization.
    local_d8 = np.where(mask, directions, 247).astype("uint8")
    local_d8.flat[outlet] = 0
    local = pyflwdir.from_array(local_d8, ftype="d8", transform=grid, latlon=False)
    write("basin", mask, "mask", 255, "uint8")
    write("dem", dem, "m")
    write("filled", filled, "m")
    write("fill-depth", filled - dem, "m")
    write("d8", local_d8, "D8", 247, "uint8")
    write("upstream-area", area, "km2")
    dy, dx = np.gradient(np.where(dem == NODATA, np.nan, dem), abs(grid.e), grid.a)
    slope = np.degrees(np.arctan(np.hypot(dx, dy)))
    write("slope", np.where(np.isfinite(slope), slope, NODATA), "degrees")
    channel_stats = []
    main = plan["main_channel_threshold_km2"]
    for threshold in plan["channel_thresholds_km2"]:
        drain = mask & (area >= threshold)
        if not drain.flat[outlet]:
            raise ValueError("El umbral no genera un cauce en la sección de salida.")
        hand = connected_hand(local, filled, mask, drain)
        write(f"hand-{threshold:g}km2", hand, "m")
        channel_stats.append(
            {
                "threshold_km2": threshold,
                "channel_pixels": int(drain.sum()),
                "hand_median_m": float(np.median(hand[mask])),
                "hand_max_m": float(hand[mask].max()),
            }
        )
    drain = mask & (area >= main)
    write("channels", drain, "mask", 255, "uint8")
    lines = [shape(f["geometry"]) for f in local.streams(mask=drain)]
    return [line for line in lines if line.length > 0], channel_stats


def stream_alignment(tributary, basin, lines, spacing, tolerances):
    """Sample the traced OSM river and measure distance to the derived network."""
    network = unary_union(lines)
    points = [tributary.interpolate(float(d)) for d in np.arange(0, tributary.length, spacing)]
    measured = [point.distance(network) for point in points if basin.covers(point)]
    if not measured:
        raise ValueError("El tramo OSM no aporta muestras dentro de la cuenca.")
    distances = np.array(measured)
    return {
        "osm_samples_total": len(points),
        "samples_inside_basin": len(measured),
        "spacing_m": spacing,
        "median_distance_m": float(np.median(distances)),
        "p90_distance_m": float(np.percentile(distances, 90)),
        "within_fraction_by_metres": {str(t): float((distances <= t).mean()) for t in tolerances},
        "scope": "Distancia del eje Damas trazado en OSM a la red calculada dentro de la cuenca.",
    }


def domain_check(previous, current, plan):
    a, b = previous["polygon"], current["polygon"]
    iou = a.intersection(b).area / a.union(b).area
    same_outlet = previous["snap"]["selected_xy"] == current["snap"]["selected_xy"]
    checks = plan["quality_checks"]
    valid = all(
        d["quality"]["domain_complete_check_passed"]
        and d["quality"]["area_balance_relative_error"]
        <= checks["maximum_area_balance_relative_error"]
        for d in (previous, current)
    )
    return {
        "domains": [previous["id"], current["id"]],
        "area_iou": iou,
        "same_outlet_pixel": same_outlet,
        "passed": valid and same_outlet and iou >= checks["minimum_domain_stability_iou"],
    }


def build_terrain():
    start, clock = utc_now(), time.perf_counter()
    extension = load_json(EXTENSION.read_bytes())
    base_path = REPO_ROOT / extension["base_plan"]
    plan = load_json(base_path.read_bytes())
    osm_path = REPO_ROOT / plan["osm_body"]
    osm_source = load_json((REPO_ROOT / plan["osm_source"]).read_bytes())
    if digest(osm_path) != osm_source["sha256"]:
        raise ValueError("La respuesta OSM difiere de la fuente registrada.")
    trace = trace_tributary(load_json(osm_path.read_bytes()))
    river, receiver = projected_lines(trace, plan["crs"])
    domains = []
    checks = []
    for i, bounds in enumerate([*plan["domains_wgs84"], extension["additional_domain_wgs84"]]):
        domain_start = time.perf_counter()
        dem, grid, sources = load_projected_dem(bounds, plan["crs"], plan["pixel_size_m"])
        filled, dirs, flow, area = derive_flow(dem, grid)
        outlet, snap = snap_to_tributary(area, grid, river, receiver, plan["outlet"])
        mask = flow.basins(idxs=np.array([outlet])) == 1
        domains.append(
            {
                "id": chr(ord("A") + i),
                "bbox_wgs84": bounds,
                "grid_shape": list(dem.shape),
                "polygon": basin_polygon(mask, grid),
                "snap": snap,
                "quality": quality_checks(mask, dem, grid, outlet, area),
                "seconds": round(time.perf_counter() - domain_start, 3),
            }
        )
        if len(domains) >= 2:
            checks.append(domain_check(domains[-2], domains[-1], plan))
    run_id = start.strftime("%Y-%m-%dT%H-%M-%S-%fZ")
    evidence = REPO_ROOT / "data/evidence/hydrology" / run_id
    evidence.mkdir(parents=True, exist_ok=False)
    basin = domains[-1]["polygon"]
    report = {
        "run_id": run_id,
        "pilot_id": plan["pilot_id"],
        "started_at": iso(start),
        "operational_risk": False,
        "field_verified": False,
        "plan": plan,
        "plan_extension": extension,
        "plan_sha256": digest(base_path),
        "extension_sha256": digest(EXTENSION),
        "inputs": {"terrain": sources, "osm": osm_source},
        "versions": {p: version(p) for p in ("pyflwdir", "numpy", "rasterio", "pyproj", "shapely")},
        "lock_sha256": digest(REPO_ROOT / "apps/api/uv.lock"),
        "runtime": {
            "python": platform.python_version(),
            "platform": platform.system(),
            "processor": platform.processor(),
            "gdal": rasterio.__gdal_version__,
        },
        "domains": [{k: v for k, v in d.items() if k != "polygon"} for d in domains],
        "comparisons": checks,
        "topology": {k: v for k, v in trace.items() if not k.endswith("coordinates")},
        "attribution": [ATTRIBUTION, osm_source["attribution"]],
    }
    if not checks[-1]["passed"]:
        report["status"] = "domain_check_failed"
        save_json(evidence / "manifest.json", report)
        raise ValueError(
            "La cuenca requiere otro contraste de dominio. Evidencia: " + str(evidence)
        )

    folder = REPO_ROOT / "data/terrain/derived" / run_id
    folder.mkdir(parents=True, exist_ok=False)
    lines, sensitivity = grid_products(folder, plan, dem, grid, filled, dirs, area, mask, outlet)
    to_wgs = Transformer.from_crs(plan["crs"], "EPSG:4326", always_xy=True).transform
    common = {"pilot_id": plan["pilot_id"], "status": "exploratory", "run_id": run_id}

    def feature(geom, **properties):
        return {
            "type": "Feature",
            "geometry": mapping(orient_polygons(project(to_wgs, geom))),
            "properties": {**common, **properties},
        }

    save_json(
        evidence / "basin.geojson",
        {**feature(basin, area_km2=basin.area / 1e6), "attribution": report["attribution"]},
    )
    save_json(
        evidence / "streams.geojson",
        {
            "type": "FeatureCollection",
            "attribution": report["attribution"],
            "features": [
                feature(line, threshold_km2=plan["main_channel_threshold_km2"]) for line in lines
            ],
        },
    )
    save_json(
        evidence / "control.geojson",
        {
            "type": "FeatureCollection",
            "attribution": report["attribution"],
            "features": [
                feature(Point(snap["selected_xy"]), role="dem_outlet"),
                feature(Point(snap["target_xy"]), role="planned_section"),
                feature(Point(river.coords[-1]), role="osm_junction"),
                feature(river, role="osm_tributary"),
                feature(receiver, role="osm_receiver"),
            ],
        },
    )
    depth = (filled - dem)[mask]
    qc = plan["quality_checks"]
    report.update(
        {
            "status": "exploratory_pending_local_review",
            "hand_sensitivity": sensitivity,
            "main_stream_segments": len(lines),
            "fill": {
                "max_m": float(depth.max()),
                "pixels_above_metres": {
                    str(t): int((depth > t).sum()) for t in qc["report_fill_depths_above_m"]
                },
            },
            "alignment": stream_alignment(
                river, basin, lines, plan["pixel_size_m"], qc["report_stream_alignment_distances_m"]
            ),
            "outlet_wgs84": list(to_wgs(*snap["selected_xy"])),
        }
    )
    from .terrain_plot import plot_terrain

    plot_terrain(
        evidence / "preview.png",
        folder,
        lines,
        river,
        snap["selected_xy"],
        basin,
        plan["main_channel_threshold_km2"],
    )
    report["files"] = {
        path.relative_to(REPO_ROOT).as_posix(): digest(path)
        for path in sorted(
            [*folder.glob("*.tif"), *evidence.glob("*.geojson"), evidence / "preview.png"]
        )
    }
    report["seconds"] = round(time.perf_counter() - clock, 3)
    save_json(evidence / "manifest.json", report)
    return {
        "status": report["status"],
        "basin_area_km2": basin.area / 1e6,
        "manifest": (evidence / "manifest.json").relative_to(REPO_ROOT).as_posix(),
    }
