"""Reproducible, explicitly exploratory terrain preprocessing for the pilot."""

from __future__ import annotations

import hashlib
import math
import re

import numpy as np
import pyflwdir
import rasterio
from affine import Affine
from pyproj import Transformer
from rasterio.features import shapes
from rasterio.merge import merge
from rasterio.warp import Resampling, reproject, transform_bounds
from scipy.ndimage import binary_dilation
from shapely.geometry import LineString, Point, shape
from shapely.ops import transform as transform_geometry
from shapely.ops import unary_union

from .config import REPO_ROOT
from .terrain import tiles_for_bounds
from .timeutil import load_json

NODATA = -9999.0


def trace_tributary(body: dict) -> dict:
    """Trace OSM directed topology; never infer a junction from proximity alone."""
    ways = [item for item in body.get("elements", []) if item.get("type") == "way"]
    seeds = [way for way in ways if re.search("damas", way.get("tags", {}).get("name", ""), re.I)]
    receivers = [
        way for way in ways if re.search("toachi", way.get("tags", {}).get("name", ""), re.I)
    ]
    if len(seeds) != 1 or not receivers:
        raise ValueError("La selección piloto necesita un único tramo Damas y receptor Toachi.")
    coords, edges = {}, {}
    receiver_nodes = {node for way in receivers for node in way["nodes"]}
    for way in ways:
        if len(way.get("nodes", [])) != len(way.get("geometry", [])):
            raise ValueError("La geometría OSM está incompleta.")
        for node, coord in zip(way["nodes"], way["geometry"], strict=True):
            if not coord:
                raise ValueError("Falta posición de un nodo OSM.")
            coords[node] = (coord["lon"], coord["lat"])
        for first, last in zip(way["nodes"][:-1], way["nodes"][1:], strict=True):
            edges.setdefault(first, {}).setdefault(last, set()).add(way["id"])
    seed = seeds[0]
    path = list(seed["nodes"])
    way_ids = {seed["id"]}
    while path[-1] not in receiver_nodes:
        options = edges.get(path[-1], {})
        if len(options) != 1:
            raise ValueError("La continuidad OSM es incompleta o ambigua; requiere revisión.")
        node, identifiers = next(iter(options.items()))
        if node in path:
            raise ValueError("La continuidad OSM contiene un ciclo.")
        path.append(node)
        way_ids.update(identifiers)
    return {
        "seed_way_id": seed["id"],
        "tributary_way_ids": sorted(way_ids),
        "receiver_way_ids": sorted(way["id"] for way in receivers),
        "junction_node_id": path[-1],
        "junction_wgs84": list(coords[path[-1]]),
        "tributary_coordinates": [list(coords[node]) for node in path],
        "receiver_coordinates": [
            [(p["lon"], p["lat"]) for p in way["geometry"]] for way in receivers
        ],
        "interpretation": "OSM cartographic topology; not field verification.",
    }


def projected_lines(trace: dict, crs: str) -> tuple[LineString, object]:
    project = Transformer.from_crs("EPSG:4326", crs, always_xy=True).transform
    tributary = transform_geometry(project, LineString(trace["tributary_coordinates"]))
    receiver = unary_union(
        [
            transform_geometry(project, LineString(coords))
            for coords in trace["receiver_coordinates"]
            if len(coords) > 1
        ]
    )
    return tributary, receiver


def load_projected_dem(
    bounds: list, crs: str, resolution: float
) -> tuple[np.ndarray, Affine, list]:
    sources, opened = [], []
    try:
        for tile in tiles_for_bounds(bounds):
            path = REPO_ROOT / "data/terrain/raw/copernicus-glo30" / (tile + ".tif")
            source = load_json(path.with_suffix(".source.json").read_bytes())
            if hashlib.sha256(path.read_bytes()).hexdigest() != source["sha256"]:
                raise ValueError("El DEM no coincide con el hash registrado.")
            dataset = rasterio.open(path)
            opened.append(dataset)
            if dataset.crs.to_epsg() != 4326:
                raise ValueError("Se esperaba DEM en WGS84.")
            sources.append(source)
        # Keep the original pixel centres identical across processing domains.
        source_grid = opened[0].transform
        west, south, east, north = bounds
        c0, r0 = ~source_grid * (west, north)
        c1, r1 = ~source_grid * (east, south)
        left, top = source_grid * (math.floor(c0), math.floor(r0))
        right, bottom = source_grid * (math.ceil(c1), math.ceil(r1))
        mosaic, source_transform = merge(opened, bounds=(left, bottom, right, top), nodata=NODATA)
        left, bottom, right, top = transform_bounds("EPSG:4326", crs, *bounds, densify_pts=21)
        left, bottom = (
            math.floor(left / resolution) * resolution,
            math.floor(bottom / resolution) * resolution,
        )
        right, top = (
            math.ceil(right / resolution) * resolution,
            math.ceil(top / resolution) * resolution,
        )
        transform = Affine(resolution, 0, left, 0, -resolution, top)
        result = np.full(
            (round((top - bottom) / resolution), round((right - left) / resolution)),
            NODATA,
            dtype=np.float32,
        )
        reproject(
            source=mosaic[0],
            destination=result,
            src_transform=source_transform,
            src_crs="EPSG:4326",
            src_nodata=NODATA,
            dst_transform=transform,
            dst_crs=crs,
            dst_nodata=NODATA,
            resampling=Resampling.bilinear,
            num_threads=1,
        )
        return result, transform, sources
    finally:
        for dataset in opened:
            dataset.close()


def derive_flow(dem: np.ndarray, transform: Affine):
    if dem.ndim != 2 or min(dem.shape) < 3 or not np.isfinite(dem).all():
        raise ValueError("El DEM debe ser una matriz finita de al menos 3 por 3.")
    if transform.a <= 0 or transform.e >= 0 or transform.b or transform.d:
        raise ValueError("Se requiere una malla métrica regular orientada al norte.")
    filled, directions = pyflwdir.dem.fill_depressions(dem, nodata=NODATA, outlets="edge")
    flw = pyflwdir.from_array(directions, ftype="d8", transform=transform, latlon=False)
    if not flw.isvalid:
        raise ValueError("El grafo de drenaje no es válido.")
    upstream_cells = flw.upstream_area(unit="cell")
    area = upstream_cells.astype(np.float64) * (abs(transform.a * transform.e) / 1e6)
    return filled, directions, flw, area


def snap_to_tributary(
    uparea: np.ndarray, transform: Affine, tributary, receiver, parameters: dict
) -> tuple[int, dict]:
    if tributary.length < parameters["upstream_section_distance_m"]:
        raise ValueError("El tramo cartografiado es demasiado corto para la sección prevista.")
    target = tributary.interpolate(tributary.length - parameters["upstream_section_distance_m"])
    radius = parameters["snap_radius_m"]
    col0 = max(0, math.floor((target.x - radius - transform.c) / transform.a))
    col1 = min(uparea.shape[1], math.ceil((target.x + radius - transform.c) / transform.a))
    row0 = max(0, math.floor((target.y + radius - transform.f) / transform.e))
    row1 = min(uparea.shape[0], math.ceil((target.y - radius - transform.f) / transform.e))
    candidates = []
    for row in range(row0, row1):
        for col in range(col0, col1):
            x, y = transform * (col + 0.5, row + 0.5)
            point = Point(x, y)
            if (
                point.distance(target) <= radius
                and point.distance(tributary) <= parameters["maximum_distance_to_tributary_m"]
                and point.distance(receiver) >= parameters["minimum_distance_to_receiver_m"]
                and uparea[row, col] >= parameters["minimum_upstream_area_km2"]
            ):
                candidates.append(
                    (float(uparea[row, col]), -point.distance(target), row, col, point)
                )
    if not candidates:
        raise ValueError("No hay celda admisible en el tributario; no se ajusta al Toachi.")
    area, _, row, col, point = max(candidates, key=lambda item: item[:2])
    return row * uparea.shape[1] + col, {
        "target_xy": [target.x, target.y],
        "selected_xy": [point.x, point.y],
        "row": row,
        "col": col,
        "upstream_area_km2": area,
        "distance_to_target_m": point.distance(target),
        "distance_to_tributary_m": point.distance(tributary),
        "distance_to_receiver_m": point.distance(receiver),
        "admissible_cells": len(candidates),
    }


def basin_polygon(mask: np.ndarray, transform: Affine):
    polygons = [
        shape(geom)
        for geom, value in shapes(
            mask.astype(np.uint8), mask=mask, transform=transform, connectivity=4
        )
        if value == 1
    ]
    if not polygons:
        raise ValueError("La cuenca calculada está vacía.")
    result = unary_union(polygons)
    if not result.is_valid:
        raise ValueError("La geometría de cuenca no es válida.")
    return result


def quality_checks(
    mask: np.ndarray, dem: np.ndarray, transform: Affine, outlet: int, uparea: np.ndarray
) -> dict:
    invalid = dem == NODATA
    edge = binary_dilation(invalid, structure=np.ones((3, 3)))
    edge[[0, -1], :] = True
    edge[:, [0, -1]] = True
    touching = int((mask & edge).sum())
    area = float(mask.sum() * abs(transform.a * transform.e) / 1e6)
    accumulated = float(uparea.ravel()[outlet])
    return {
        "basin_pixels": int(mask.sum()),
        "basin_area_km2": area,
        "accumulated_area_km2": accumulated,
        "area_balance_relative_error": abs(area - accumulated) / area,
        "boundary_or_nodata_contact_pixels": touching,
        "domain_complete_check_passed": touching == 0,
    }


def connected_hand(flw, filled: np.ndarray, basin: np.ndarray, drain: np.ndarray) -> np.ndarray:
    # PyFlwDir also initializes unmarked pits at zero. Reject them explicitly.
    pits = flw.idxs_pit
    if np.any(basin.ravel()[pits] & ~drain.ravel()[pits]):
        raise ValueError("Una ruta de flujo termina fuera de los cauces de referencia.")
    result = flw.hand(drain=drain, elevtn=filled)
    result = np.where(basin, result, NODATA).astype(np.float32)
    if np.any(result[basin] < -1e-5) or not np.isfinite(result[basin]).all():
        raise ValueError("HAND contiene valores negativos o drenaje no alcanzado en la cuenca.")
    if not np.allclose(result[basin & drain], 0, atol=1e-5):
        raise ValueError("HAND no es cero sobre sus cauces de referencia.")
    return result
