"""Dated Damas case with spatially resolved archives and a same-mask rainfall comparator."""

from __future__ import annotations

from collections import Counter
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import httpx

from .basin_weather import load_terrain, read_grids, weighted
from .config import REPO_ROOT
from .preventive import REPLAYS, render_indices
from .terrain_build import digest, save_json
from .timeutil import iso, load_json, utc_now
from .weather import MODEL

PLAN = REPO_ROOT / "data/validation/damas-case-v2.json"


def case_design(plan):
    path = REPO_ROOT / plan["design_path"]
    if digest(path) != plan["design_sha256"]:
        raise ValueError("Cambió el diseño congelado del estudio histórico.")
    return load_json(path.read_bytes())


def fetch_archives(folder, plan, rules):
    sampling = load_json((REPO_ROOT / rules["capture"] / "capture.json").read_bytes())
    batches = []
    with httpx.Client(timeout=60) as client:
        for i, batch in enumerate(sampling["batches"]):
            original = parse_qs(urlsplit(batch["url"]).query)
            params = {
                k: original[k][0]
                for k in (
                    "latitude",
                    "longitude",
                    "hourly",
                    "models",
                    "timezone",
                    "cell_selection",
                    "elevation",
                )
            }
            for product, host, period in [
                (
                    "past",
                    "historical-forecast-api",
                    {"start_date": "2025-03-06", "end_date": "2025-03-10"},
                ),
                ("future", "single-runs-api", {"run": plan["forecast_run"], "forecast_days": 3}),
            ]:
                response = client.get(
                    f"https://{host}.open-meteo.com/v1/forecast", params={**params, **period}
                )
                response.raise_for_status()
                path = folder / f"{product}-{i}.json"
                path.write_bytes(response.content)
                batches.append(
                    {
                        "product": product,
                        "file": path.name,
                        "zones": batch["zones"],
                        "url": str(response.url),
                        "retrieved_at": iso(utc_now()),
                        "sha256": digest(path),
                    }
                )
    save_json(
        folder / "capture.json",
        {
            "reference_time": plan["reference_time"],
            "model": MODEL,
            "forecast_run": plan["forecast_run"],
            "provider_label": "Open-Meteo ECMWF IFS · archivo ensamblado y ejecución individual",
            "replay_notice": (
                "Estudio de caso. Emisión del pronóstico identificada; disponibilidad histórica "
                "del antecedente y del terreno sin verificar."
            ),
            "batches": batches,
            "protocol_sha256": digest(PLAN),
        },
    )


def case_inputs(folder, plan):
    record = load_json((folder / "capture.json").read_bytes())
    if (
        record["protocol_sha256"] != digest(PLAN)
        or record["reference_time"] != plan["reference_time"]
    ):
        raise ValueError("La captura no corresponde al protocolo.")
    terrain, counts, pixel, reaches = load_terrain()
    products = {}
    for product in ("past", "future"):
        products[product] = read_grids(
            folder, {**record, "batches": [b for b in record["batches"] if b["product"] == product]}
        )
    zones, grids = {}, {}
    for z in counts:
        a = products["past"][0][z]
        b = products["future"][0][z]
        key = a + "|" + b
        zones[z] = key
        grids[key] = {
            "antecedent_grid": a,
            "forecast_grid": b,
            "windows": {
                **{
                    k: v
                    for k, v in products["past"][1][a]["windows"].items()
                    if k.startswith("antecedent")
                },
                **{
                    k: v
                    for k, v in products["future"][1][b]["windows"].items()
                    if k.startswith("forecast")
                },
            },
        }
    for reach in reaches:
        reach.update(weighted(reach.pop("counts"), zones, grids, pixel))
    return {
        "terrain_run": terrain,
        "reference_time": record["reference_time"],
        "grids": grids,
        "local_zones": {
            z: {"grid": zones[z], "pilot_area_km2": n * pixel} for z, n in counts.items()
        },
        "basin": weighted(counts, zones, grids, pixel),
        "reaches": reaches,
    }


def comparison(folder, rules):
    results = {}
    for path in sorted(folder.glob("*.geojson")):
        trace = load_json(path.with_suffix(".trace.json").read_bytes())
        rows = load_json(path.read_bytes())["features"]
        counts = Counter()
        area = Counter()
        ranking = []
        for f in rows:
            units = trace[f["id"]]["units"]
            if not units:
                counts["unknown"] += 1
                continue
            baseline = round(100 * max(u["rain"] for u in units), 2)
            extent = sum(u["pixels"] for u in units) * 0.0009 * rules["valid_hours"]
            rain_level = (
                "high"
                if baseline >= rules["red_from"]
                else "moderate"
                if baseline >= rules["yellow_from"]
                else "low"
            )
            level = f["properties"]["level"]
            for model, category in [("rain", rain_level), ("vigia", level)]:
                counts[f"{model}_{category}"] += 1
                area[f"{model}_{category}"] += extent
            ranking.append(baseline)
        n = counts["vigia_high"] + counts["vigia_moderate"]
        cutoff = sorted(ranking, reverse=True)[n - 1] if n else None
        results[path.stem] = {
            "cells": dict(counts),
            "eligible_km2_hours": dict(area),
            "matched_alert_count": n,
            "rain_cutoff": cutoff,
            "rain_cells_above_cutoff": sum(x > cutoff for x in ranking) if n else 0,
            "rain_cells_tied_at_cutoff": ranking.count(cutoff),
            "hits": None,
            "lead_time_hours": None,
        }
    return results


def study_case(replay: Path | None):
    plan = load_json(PLAN.read_bytes())
    rules = case_design(plan)
    if replay is None:
        folder = (
            REPO_ROOT / "data/evidence/historical-case" / utc_now().strftime("%Y%m%dT%H%M%S%fZ")
        )
        folder.mkdir(parents=True, exist_ok=False)
        fetch_archives(folder, plan, rules)
    else:
        folder = replay
    inputs = case_inputs(folder, plan)
    if replay is None:
        save_json(folder / "inputs.json", inputs)
    elif load_json((folder / "inputs.json").read_bytes()) != inputs:
        raise ValueError("Los archivos históricos no reproducen las entradas.")
    run = render_indices(folder, rules)["run"]
    results = comparison(REPLAYS / run, rules)
    report = {
        "case": plan["episode"],
        "role": plan["role"],
        "reference": plan["reference_time"],
        "eligible_incidents": 0,
        "terrain_vs_rain_performance": None,
        "comparison": results,
    }
    if replay is None:
        save_json(folder / "comparison.json", report)
    elif load_json((folder / "comparison.json").read_bytes()) != report:
        raise ValueError("Cambió el contraste histórico.")
    return {"folder": str(folder), "run": run, "basin": inputs["basin"]["windows"]}
