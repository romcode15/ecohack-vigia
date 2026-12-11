"""Access/readability probe only. Does not delineate catchments or compute hazard."""

from __future__ import annotations

import hashlib
import math
import platform
import time

import httpx

from .config import REPO_ROOT
from .timeutil import canonical, iso, load_json, utc_now


def tiles_for_bounds(bounds: list[float]) -> list[str]:
    west, south, east, north = bounds
    if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
        raise ValueError("Envolvente WGS84 inválida.")
    result = []
    for lat in range(math.floor(south), math.ceil(north)):
        for lon in range(math.floor(west), math.ceil(east)):
            northing = ("N" if lat >= 0 else "S") + f"{abs(lat):02d}_00"
            easting = ("E" if lon >= 0 else "W") + f"{abs(lon):03d}_00"
            result.append(f"Copernicus_DSM_COG_10_{northing}_{easting}_DEM")
    if len(result) > 4:
        raise ValueError("La prueba está limitada a cuatro teselas; revisar la envolvente.")
    return result


def probe_terrain() -> dict:
    try:
        import numpy as np
        import rasterio
        from rasterio.windows import from_bounds
    except ImportError as error:
        raise ValueError("Instala el grupo geo: npm.cmd run api:setup -- --group geo") from error
    config = load_json((REPO_ROOT / "data/pilot/terrain-screening.json").read_bytes())
    bounds = config["bounds_wgs84"]
    raw_dir = REPO_ROOT / "data/terrain/raw/copernicus-glo30"
    raw_dir.mkdir(parents=True, exist_ok=True)
    started, elapsed_start = utc_now(), time.perf_counter()
    results = []
    with httpx.Client(timeout=60, follow_redirects=False) as client:
        for tile in tiles_for_bounds(bounds):
            path = raw_dir / (tile + ".tif")
            metadata_path = path.with_suffix(".source.json")
            url = "https://copernicus-dem-30m.s3.amazonaws.com/" + tile + "/" + tile + ".tif"
            if path.exists():
                if not metadata_path.exists():
                    raise ValueError("Existe una tesela sin procedencia registrada: " + tile)
                source = load_json(metadata_path.read_bytes())
                if hashlib.sha256(path.read_bytes()).hexdigest() != source["sha256"]:
                    raise ValueError("La tesela local no coincide con su hash: " + tile)
            else:
                part = path.with_suffix(".part")
                digest, size = hashlib.sha256(), 0
                try:
                    with client.stream("GET", url) as response:
                        response.raise_for_status()
                        with part.open("wb") as target:
                            for chunk in response.iter_bytes(1_048_576):
                                size += len(chunk)
                                if size > 150_000_000:
                                    raise ValueError("La tesela supera el tamaño esperado.")
                                target.write(chunk)
                                digest.update(chunk)
                        source = {
                            "url": url,
                            "retrieved_at": iso(utc_now()),
                            "sha256": digest.hexdigest(),
                            "bytes": size,
                            "etag": response.headers.get("etag"),
                        }
                    part.replace(path)
                    metadata_path.write_text(canonical(source) + "\n", encoding="utf-8")
                finally:
                    # Only the explicitly named temporary download inside raw_dir is removed.
                    if part.exists():
                        part.unlink()
            read_start = time.perf_counter()
            with rasterio.open(path) as dataset:
                if dataset.crs != rasterio.crs.CRS.from_epsg(4326):
                    raise ValueError("La tesela no usa el CRS WGS84 esperado.")
                overlap = [
                    max(bounds[0], dataset.bounds.left),
                    max(bounds[1], dataset.bounds.bottom),
                    min(bounds[2], dataset.bounds.right),
                    min(bounds[3], dataset.bounds.top),
                ]
                window = from_bounds(*overlap, transform=dataset.transform)
                data = dataset.read(1, window=window, masked=True)
                valid = data.compressed()
                if valid.size == 0 or not np.isfinite(valid).all():
                    raise ValueError("La muestra del DEM no contiene alturas utilizables.")
                results.append(
                    {
                        "tile_id": tile,
                        "source": source,
                        "local_path": path.relative_to(REPO_ROOT).as_posix(),
                        "crs": dataset.crs.to_string(),
                        "width": dataset.width,
                        "height": dataset.height,
                        "bounds_wgs84": list(dataset.bounds),
                        "pixel_size_degrees": list(dataset.res),
                        "nodata": dataset.nodata,
                        "sample_bounds_wgs84": overlap,
                        "sample_shape": list(data.shape),
                        "valid_pixels": int(valid.size),
                        "missing_pixels": int(data.size - valid.size),
                        "minimum_height_m": float(valid.min()),
                        "maximum_height_m": float(valid.max()),
                        "read_seconds": round(time.perf_counter() - read_start, 3),
                    }
                )
    report = {
        "started_at": iso(started),
        "completed_at": iso(utc_now()),
        "elapsed_seconds": round(time.perf_counter() - elapsed_start, 3),
        "python": platform.python_version(),
        "rasterio": rasterio.__version__,
        "purpose": config["purpose"],
        "bounds_wgs84": bounds,
        "outlet_verified": False,
        "catchment_delineated": False,
        "drainage_computed": False,
        "hand_computed": False,
        "risk_indices_generated": False,
        "tiles": results,
        "limitations": config["limitations"],
    }
    report_dir = REPO_ROOT / "data/evidence/terrain"
    report_dir.mkdir(parents=True, exist_ok=True)
    name = started.strftime("%Y-%m-%dT%H-%M-%SZ") + "-dem-access.json"
    (report_dir / name).write_text(canonical(report) + "\n", encoding="utf-8")
    return report
