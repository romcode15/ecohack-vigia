"""Tres ejecuciones locales de reconstrucción, sin usar una base de desarrollo."""

from __future__ import annotations

import argparse
import os
from datetime import timedelta
from pathlib import Path
from urllib.parse import urlsplit

import httpx

from .config import REPO_ROOT
from .migrations import migrate
from .objects import LocalObjectStore
from .postgres_store import PostgresStore
from .publication import latest_publication, read_layer, refresh_shared, sha
from .timeutil import canonical, instant, iso, load_json, utc_now


def accept(url: str, inputs: list[Path], output: Path, objects: Path) -> dict:
    target = urlsplit(url)
    if (
        target.scheme not in {"postgresql", "postgres"}
        or target.hostname not in {"127.0.0.1", "localhost"}
        or not target.path.lstrip("/").startswith("vigia_test_h10_")
    ):
        raise ValueError("La aceptación requiere una base local nueva vigia_test_h10_*.")
    if len(inputs) < 3 or output.exists() or objects.exists():
        raise ValueError("Se requieren al menos tres capturas y destinos nuevos de aceptación.")
    references = [instant(load_json(path.read_bytes())["reference_time"]) for path in inputs]
    if references != sorted(set(references)):
        raise ValueError("Las capturas deben tener referencias distintas y en orden temporal.")
    migrate(url)
    store = PostgresStore(url, LocalObjectStore(objects))
    store.initialize()
    counts = store.counts()
    if any(
        counts[key]
        for key in ("engine_runs", "risk_snapshots", "weather_captures", "citizen_reports")
    ):
        raise ValueError("La base de aceptación contiene datos. No se modificaron sus registros.")
    from .basin_weather import basin_weather
    from .preventive import DESIGN, render_indices

    rows = []
    failures = []
    for index, source in enumerate(inputs):
        reference = references[index]

        def outage():
            raise httpx.ConnectError("controlled acceptance outage")

        if index == 1:
            try:
                refresh_shared(store, clock=lambda current=reference: current, builder=outage)
            except httpx.ConnectError:
                failures.append(
                    {"reference_time": iso(reference), "fault": "controlled_source_outage"}
                )
            else:
                raise AssertionError("El fallo de fuente no se propagó.")

        calculation = {}

        def build(source=source, reference=reference, calculation=calculation):
            calculation["started_at"] = iso(utc_now())
            basin_weather(source.parent)
            result = render_indices(source.parent, load_json(DESIGN.read_bytes()))
            calculation["finished_at"] = iso(utc_now())
            return iso(reference), result["run"], str(source)

        began = utc_now()
        result = refresh_shared(store, clock=lambda current=reference: current, builder=build)
        if result["status"] != "published":
            raise AssertionError("El ciclo no se publicó.")
        capture = load_json(source.with_name("capture.json").read_bytes())
        layers = []
        for hazard in ("flood", "landslide"):
            for horizon in (6, 24):
                raw = read_layer(store, result["run"], hazard, horizon)
                if raw is None:
                    raise AssertionError("Falta una capa publicada.")
                data = load_json(raw)
                quality = {}
                for feature in data["features"]:
                    status = feature["properties"]["quality"]["status"]
                    quality[status] = quality.get(status, 0) + 1
                layers.append(
                    {
                        "hazard": hazard,
                        "horizon_hours": horizon,
                        "sha256": sha(raw),
                        "cells": len(data["features"]),
                        "quality": quality,
                    }
                )
        if latest_publication(store, reference)["run"] != result["run"]:
            raise AssertionError("La ejecución recién publicada no está disponible.")
        if latest_publication(store, reference + timedelta(hours=1)) is not None:
            raise AssertionError("Se prolongó la vigencia original.")
        repeated = refresh_shared(store, clock=lambda current=reference: current, builder=outage)
        if repeated["status"] != "already_published":
            raise AssertionError("Un job duplicado no fue reconocido.")
        with store._connect() as db:
            published = db.execute(
                "SELECT published_at FROM vigia.latest_publication WHERE scope='damas_pilot'"
            ).fetchone()["published_at"]
        rows.append(
            {
                "reference_time": iso(reference),
                "source_retrieved_at": [batch["retrieved_at"] for batch in capture["batches"]],
                "source_issued_at": None,
                "source_capture_sha256": sha(source.with_name("capture.json").read_bytes()),
                "inputs_sha256": sha(source.read_bytes()),
                "started_at": iso(began),
                "calculation": calculation,
                "published_at": iso(published),
                "checked_at": iso(utc_now()),
                "run": result["run"],
                "execution_mode": "historical_replay",
                "layers": layers,
                "available_at_replay_reference": True,
                "unavailable_at_expiry": True,
                "duplicate_ignored": True,
            }
        )
    evidence = {
        "checked_at": iso(utc_now()),
        "kind": "local_replay_acceptance",
        "consecutive_executions": len(rows),
        "adjacent_reference_hours": all(
            b - a == timedelta(hours=1) for a, b in zip(references, references[1:], strict=False)
        ),
        "real_time_hourly_monitoring": False,
        "physical_acceptance": "pending_team_confirmation",
        "protocol": "docs/validation/h10-local-plan.md",
        "protocol_sha256": sha((REPO_ROOT / "docs/validation/h10-local-plan.md").read_bytes()),
        "source_nature": "captured_model_series",
        "availability_at_original_reference": "unverified",
        "predictive_performance": None,
        "cycles": rows,
        "controlled_failures": failures,
        "notice": (
            "Tres ejecuciones secuenciales de reconstrucción con fuentes reales, reloj de "
            "reproducción y referencias no contiguas. No valida pronóstico "
            "ni operación horaria continua."
        ),
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(canonical(evidence) + "\n", encoding="utf8")
    return {
        "evidence": str(output),
        "cycles": len(rows),
        "controlled_failures": len(failures),
        "predictive_performance": None,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inputs", type=Path, action="append", required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--objects", type=Path, required=True)
    args = parser.parse_args()
    try:
        result = accept(
            os.environ.get("VIGIA_TEST_DATABASE_URL", ""), args.inputs, args.output, args.objects
        )
        print(canonical(result))
        return 0
    except Exception as error:
        print(canonical({"status": "acceptance_failed", "error": type(error).__name__}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
