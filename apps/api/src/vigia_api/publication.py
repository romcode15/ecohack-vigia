"""Conservación y publicación completa del motor en PostgreSQL y objetos locales."""

from __future__ import annotations

import hashlib
import os
import re
import subprocess
from datetime import timedelta
from pathlib import Path

from .config import REPO_ROOT
from .contracts import validate_risk_cells
from .storage_errors import StorageUnavailable
from .store import SnapshotConflict
from .timeutil import canonical, instant, iso, load_json, utc_now

COMBINATIONS = [(hazard, horizon) for hazard in ("flood", "landslide") for horizon in (6, 24)]


def sha(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def code_version() -> str:
    result = subprocess.run(
        ["git", "rev-parse", "HEAD"], cwd=REPO_ROOT, capture_output=True, text=True, check=True
    )
    code = hashlib.sha256()
    for file in sorted(Path(__file__).parent.glob("*.py")):
        code.update(file.name.encode())
        code.update(file.read_bytes())
    return result.stdout.strip() + "+source-" + code.hexdigest()[:16]


def put_verified(objects, raw: bytes) -> dict:
    uri = objects.put(raw)
    if objects.get(uri) != raw:
        raise ValueError("El objeto guardado no conserva los bytes originales.")
    return {"uri": uri, "sha256": sha(raw), "bytes": len(raw)}


def read_bundle(folder: Path, source: Path) -> dict:
    manifest_raw = (folder / "manifest.json").read_bytes()
    manifest = load_json(manifest_raw)
    run = manifest["run"]
    if not re.fullmatch(r"[0-9]{8}T[0-9]{12}Z", run):
        raise ValueError("Identificador de ejecución no válido.")
    files = {"manifest.json": manifest_raw}
    for name, digest in manifest["files"].items():
        if Path(name).name != name or "/" in name or "\\" in name:
            raise ValueError("Nombre de archivo de ejecución no válido.")
        raw = (folder / name).read_bytes()
        if sha(raw) != digest:
            raise ValueError("Un archivo de ejecución no coincide con el manifiesto.")
        files[name] = raw
    docs = {}
    for hazard, horizon in COMBINATIONS:
        name = f"{hazard}-{horizon}h"
        document = validate_risk_cells(load_json(files[name + ".geojson"]))
        load_json(files[name + ".trace.json"])
        m = document["metadata"]
        if (m["run_id"], m["hazard"], m["horizon_hours"], m["execution_mode"]) != (
            run + "-" + name,
            hazard,
            horizon,
            "historical_replay",
        ):
            raise ValueError("Las cuatro capas deben pertenecer a la misma reconstrucción.")
        docs[name] = document
    references = {d["metadata"]["reference_time"] for d in docs.values()}
    if len(references) != 1:
        raise ValueError("Las capas tienen referencias temporales diferentes.")
    inputs_raw = source.read_bytes()
    inputs = load_json(inputs_raw)
    capture_raw = source.with_name("capture.json").read_bytes()
    capture = load_json(capture_raw)
    if "source_capture_sha256" not in inputs:
        raise ValueError("Se requieren entradas H04B con vínculo hash a la captura.")
    if (
        sha(inputs_raw) != manifest["input_sha256"]
        or sha(capture_raw) != inputs["source_capture_sha256"]
    ):
        raise ValueError("Los insumos no coinciden con los hashes de ejecución.")
    if inputs["reference_time"] not in references or capture["reference_time"] not in references:
        raise ValueError("Los insumos no tienen la referencia de las capas.")
    terrain_run = manifest["terrain_run"]
    if not re.fullmatch(r"[0-9TZ:.\-]+", terrain_run) or terrain_run != inputs["terrain_run"]:
        raise ValueError("Versión del terreno no válida.")
    terrain_raw = (
        REPO_ROOT / "data/evidence/hydrology" / terrain_run / "manifest.json"
    ).read_bytes()
    if sha(files["design.json"]) != manifest["design_sha256"]:
        raise ValueError("El diseño no coincide con el hash registrado.")
    for d in docs.values():
        sources = {s["id"]: s for s in d["metadata"]["sources"]}
        if sources["weather"]["uri"] != "urn:sha256:" + sha(inputs_raw) or sources["terrain"][
            "uri"
        ] != "urn:sha256:" + sha(terrain_raw):
            raise ValueError("Las fuentes declaradas no coinciden con los insumos.")
    originals = {
        "inputs.json": inputs_raw,
        "capture.json": capture_raw,
        "terrain-manifest.json": terrain_raw,
    }
    for batch in capture["batches"]:
        name = batch["file"]
        if Path(name).name != name or "/" in name or "\\" in name:
            raise ValueError("Nombre de original meteorológico no válido.")
        raw = source.with_name(name).read_bytes()
        if sha(raw) != batch["sha256"]:
            raise ValueError("Un original meteorológico no coincide con su hash.")
        originals[name] = raw
    return {
        "manifest": manifest,
        "files": files,
        "originals": originals,
        "documents": docs,
        "reference": references.pop(),
        "capture": capture,
    }


def publish_bundle(
    store, folder: Path, source: Path, *, version: str | None = None, cycle: str | None = None
) -> dict:
    bundle = read_bundle(folder, source)
    manifest = bundle["manifest"]
    run = manifest["run"]
    objects = {
        name: put_verified(store.objects, raw)
        for name, raw in {**bundle["files"], **bundle["originals"]}.items()
    }
    terrain_id = manifest["terrain_run"] + "-" + objects["terrain-manifest.json"]["sha256"][:12]
    design = load_json(bundle["files"]["design.json"])
    reference = instant(bundle["reference"])
    expires = reference + timedelta(hours=1)
    capture_ids = []
    for batch in bundle["capture"]["batches"]:
        raw = bundle["originals"][batch["file"]]
        capture_id = "basin-" + sha(bundle["originals"]["capture.json"])[:24] + "-" + sha(raw)[:12]
        metadata = {
            "capture_id": capture_id,
            "reference_time": bundle["reference"],
            "point": {
                "id": "damas-batch-" + sha(raw)[:16],
                "scope": "damas_pilot",
                "station": False,
            },
            "response_grid": {"kind": "multi_point_model_batch", "queried_zones": batch["zones"]},
            "windows": {
                "batch": {
                    "status": "unassessed",
                    "notice": "Ventanas por cuadrícula en inputs.json; no es una medición puntual.",
                }
            },
            "source": {
                "provider": "Open-Meteo",
                "model": bundle["capture"]["model"],
                "nature": "captured_model_series",
                "sha256": sha(raw),
                "retrieved_at": batch["retrieved_at"],
                "issued_at": None,
                "variable": "precipitation",
                "url": batch["url"],
            },
        }
        capture_ids.append(store.save_weather(metadata, raw))
    with store._connect() as db:
        # Serializar también publicaciones manuales: nunca retroceder el puntero de la provincia.
        db.execute("SELECT pg_advisory_xact_lock(hashtext('vigia:publication'))")
        db.execute(
            "INSERT INTO vigia.terrain_versions(terrain_id, provenance, version, "
            "resolution_m, coverage, manifest_uri, manifest_sha256)"
            " VALUES(%s,%s,%s,30,%s,%s,%s) ON CONFLICT(terrain_id) DO NOTHING",
            (
                terrain_id,
                canonical(
                    {
                        "source": "Copernicus GLO-30 / OSM",
                        "manifest": objects["terrain-manifest.json"],
                    }
                ),
                manifest["terrain_run"],
                canonical({"scope": "damas_pilot"}),
                objects["terrain-manifest.json"]["uri"],
                objects["terrain-manifest.json"]["sha256"],
            ),
        )
        old = db.execute("SELECT inputs FROM vigia.engine_runs WHERE run_id=%s", (run,)).fetchone()
        if old and canonical(old["inputs"]) != canonical(objects):
            raise SnapshotConflict("La ejecución ya existe con otros objetos.")
        db.execute(
            "INSERT INTO vigia.engine_runs(run_id, scope, execution_mode, "
            "reference_time, code_version, design_version, design_sha256, terrain_id,"
            " capture_id, inputs, coverage, status)"
            " VALUES(%s,'damas_pilot','historical_replay',%s,%s,%s,%s,%s,%s,%s,%s,'validated')"
            " ON CONFLICT(run_id) DO NOTHING",
            (
                run,
                reference,
                version or code_version(),
                design["version"],
                manifest["design_sha256"],
                terrain_id,
                capture_ids[0],
                canonical(objects),
                canonical(manifest["results"]),
            ),
        )
        for hazard, horizon in COMBINATIONS:
            name = f"{hazard}-{horizon}h"
            db.execute(
                "INSERT INTO vigia.run_outputs(run_id, hazard, horizon_hours, layer_uri, "
                "layer_sha256, trace_uri, trace_sha256, valid_from, valid_until, "
                "verified_at)"
                " VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,now())"
                " ON CONFLICT(run_id,hazard,horizon_hours) DO NOTHING",
                (
                    run,
                    hazard,
                    horizon,
                    objects[name + ".geojson"]["uri"],
                    objects[name + ".geojson"]["sha256"],
                    objects[name + ".trace.json"]["uri"],
                    objects[name + ".trace.json"]["sha256"],
                    reference,
                    expires,
                ),
            )
        latest = db.execute(
            "SELECT r.reference_time FROM vigia.latest_publication p JOIN "
            "vigia.engine_runs r USING(run_id) WHERE p.scope='damas_pilot'"
        ).fetchone()
        if latest is None or latest["reference_time"] <= reference:
            db.execute("SELECT vigia.publish_run(%s)", (run,))
        if cycle:
            db.execute(
                "UPDATE vigia.pipeline_cycles SET status='published', run_id=%s, "
                "finished_at=now() WHERE cycle_key=%s",
                (run, cycle),
            )
    return {
        "status": "published",
        "run": run,
        "reference": iso(reference),
        "objects": len(objects),
        "execution_mode": "historical_replay",
    }


def latest_publication(store, now) -> dict | None:
    with store._connect() as db:
        row = db.execute(
            "SELECT r.run_id, r.reference_time FROM vigia.latest_publication p JOIN "
            "vigia.engine_runs r USING(run_id) WHERE p.scope='damas_pilot'"
        ).fetchone()
    if row is None:
        return None
    ref = row["reference_time"]
    if now < ref or now >= ref + timedelta(hours=1):
        return None
    return {
        "run": row["run_id"],
        "reference_time": iso(ref),
        "valid_until": iso(ref + timedelta(hours=1)),
        "execution_mode": "historical_replay",
        "risk_cells_path": f"/api/v1/replays/{row['run_id']}/risk-cells",
    }


def read_layer(store, run: str, hazard: str, horizon: int) -> bytes | None:
    with store._connect() as db:
        row = db.execute(
            "SELECT o.layer_uri, o.layer_sha256 FROM vigia.run_outputs o JOIN "
            "vigia.engine_runs r USING(run_id) WHERE o.run_id=%s AND hazard=%s AND "
            "horizon_hours=%s AND r.status='validated' AND verified_at IS NOT NULL",
            (run, hazard, horizon),
        ).fetchone()
    if row is None:
        return None
    try:
        raw = store.objects.get(row["layer_uri"])
        if sha(raw) != row["layer_sha256"]:
            raise ValueError("Hash incorrecto.")
        validate_risk_cells(load_json(raw))
        return raw
    except (OSError, ValueError) as error:
        raise StorageUnavailable(
            "El resultado publicado no está disponible o no conserva su integridad."
        ) from error


def refresh_shared(store, *, clock=utc_now, builder=None) -> dict:
    from .refresh import produce

    start = clock().replace(minute=0, second=0, microsecond=0)
    key = "damas_pilot:" + iso(start)
    with store._connect() as db:
        claimed = db.execute(
            "SELECT pg_try_advisory_lock(hashtext(%s)) AS claimed", (key,)
        ).fetchone()["claimed"]
        if not claimed:
            return {"status": "in_progress", "reference": iso(start)}
        try:
            row = db.execute(
                "SELECT status,run_id FROM vigia.pipeline_cycles WHERE cycle_key=%s", (key,)
            ).fetchone()
            if row and row["status"] == "published":
                return {
                    "status": "already_published",
                    "run": row["run_id"],
                    "reference": iso(start),
                }
            db.execute(
                "INSERT INTO vigia.pipeline_cycles(cycle_key, status, worker) VALUES(%s, "
                "'claimed', %s) ON CONFLICT(cycle_key) DO UPDATE SET status='claimed', "
                "attempts=pipeline_cycles.attempts+1, claimed_at=now(), finished_at=NULL,"
                " worker=EXCLUDED.worker",
                (key, "local-" + str(os.getpid())),
            )
            db.commit()
            try:
                actual, run, source = (builder or produce)()
                if instant(actual) != start or clock() >= start + timedelta(hours=1):
                    raise ValueError("La captura pertenece a otra hora o ya venció.")
                return publish_bundle(
                    store, REPO_ROOT / "data/evidence/preventive" / run, Path(source), cycle=key
                )
            except Exception as error:
                # No copiar mensajes externos que puedan contener URL, SQL o credenciales.
                db.execute(
                    "INSERT INTO vigia.pipeline_failures(cycle_key, stage, reason) VALUES(%s,"
                    " 'capture_calculate_publish', %s)",
                    (key, type(error).__name__),
                )
                db.execute(
                    "UPDATE vigia.pipeline_cycles SET status='failed',finished_at=now()"
                    " WHERE cycle_key=%s",
                    (key,),
                )
                db.commit()
                raise
        finally:
            db.execute("SELECT pg_advisory_unlock(hashtext(%s))", (key,))
