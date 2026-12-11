"""Conservación y publicación completa del motor en PostgreSQL y objetos locales."""

from __future__ import annotations

import hashlib
import os
import re
import subprocess
from datetime import timedelta
from pathlib import Path
from uuid import uuid4

from .config import REPO_ROOT
from .contracts import validate_risk_cells
from .operational import live_context
from .storage_errors import StorageUnavailable
from .store import SnapshotConflict
from .timeutil import canonical, instant, iso, load_json, utc_now

COMBINATIONS = [(hazard, horizon) for hazard in ("flood", "landslide") for horizon in (6, 24)]


def sha(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def code_version() -> str:
    revision = os.environ.get("VIGIA_CODE_REVISION")
    if revision and not re.fullmatch(r"[a-f0-9]{40}", revision):
        raise ValueError("VIGIA_CODE_REVISION debe ser el SHA del código.")
    if not revision:
        try:
            result = subprocess.run(
                ["git", "rev-parse", "HEAD"],
                cwd=REPO_ROOT,
                capture_output=True,
                text=True,
                check=False,
            )
            revision = result.stdout.strip() if result.returncode == 0 else "no-git"
        except OSError:
            revision = "no-git"
    code = hashlib.sha256()
    for file in sorted(Path(__file__).parent.glob("*.py")):
        code.update(file.name.encode())
        code.update(file.read_bytes())
    return revision + "+source-" + code.hexdigest()[:16]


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
        if (m["run_id"], m["hazard"], m["horizon_hours"]) != (
            run + "-" + name,
            hazard,
            horizon,
        ) or m["execution_mode"] not in {"historical_replay", "operational"}:
            raise ValueError("Las cuatro capas deben pertenecer a la misma ejecución.")
        docs[name] = document
    references = {d["metadata"]["reference_time"] for d in docs.values()}
    if len(references) != 1:
        raise ValueError("Las capas tienen referencias temporales diferentes.")
    modes = {d["metadata"]["execution_mode"] for d in docs.values()}
    if len(modes) != 1:
        raise ValueError("Las capas no pueden mezclar operación y reconstrucción.")
    mode = modes.pop()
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
    design = load_json(files["design.json"])
    for d in docs.values():
        if d["metadata"]["parameters"]["version"] != design["version"]:
            raise ValueError("La capa no declara la versión de parámetros utilizada.")
        if mode == "operational" and (
            d["metadata"].get("operational_context")
            != live_context(capture, instant(d["metadata"]["generated_at"]))
        ):
            raise ValueError("La procedencia operativa no coincide con la captura original.")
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
        "execution_mode": mode,
    }


def publish_bundle(
    store,
    folder: Path,
    source: Path,
    *,
    version: str | None = None,
    cycle: str | None = None,
    claim_token: str | None = None,
    execution_mode: str | None = None,
    clock=utc_now,
) -> dict:
    bundle = read_bundle(folder, source)
    mode = bundle["execution_mode"]
    if execution_mode is not None and mode != execution_mode:
        raise ValueError("El modo de la ejecución no coincide con el solicitado.")
    if mode == "operational":
        for doc in bundle["documents"].values():
            validate_risk_cells(doc, as_of=clock())
            if instant(doc["metadata"]["generated_at"]) > clock():
                raise ValueError("La generación operativa está en el futuro.")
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
        if cycle:
            assert_cycle_owner(db, cycle, claim_token)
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
            " VALUES(%s,'damas_pilot',%s,%s,%s,%s,%s,%s,%s,%s,%s,'validated')"
            " ON CONFLICT(run_id) DO NOTHING",
            (
                run,
                mode,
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
            "SELECT r.reference_time,r.execution_mode FROM vigia.latest_publication p JOIN "
            "vigia.engine_runs r USING(run_id) WHERE p.scope='damas_pilot'"
        ).fetchone()
        if latest is None or (
            (mode == "operational" or latest["execution_mode"] != "operational")
            and (latest["execution_mode"] != mode or latest["reference_time"] <= reference)
        ):
            if mode == "operational":
                for doc in bundle["documents"].values():
                    validate_risk_cells(doc, as_of=clock())
            db.execute("SELECT vigia.publish_run(%s)", (run,))
            if mode == "operational":
                from .alert_repository import enqueue

                def alert_query(sql, args=()):
                    return db.execute(sql.replace("@", "vigia.").replace("?", "%s"), args)

                enqueue(alert_query, run, iso(reference), iso(expires), iso(clock()))
        if cycle:
            assert_cycle_owner(db, cycle, claim_token)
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
        "execution_mode": mode,
    }


def latest_publication(store, now, *, execution_mode=None) -> dict | None:
    with store._connect() as db:
        row = db.execute(
            "SELECT r.run_id, r.reference_time,r.execution_mode "
            "FROM vigia.latest_publication p JOIN "
            "vigia.engine_runs r USING(run_id) WHERE p.scope='damas_pilot'"
        ).fetchone()
    if row is None:
        return None
    mode = row["execution_mode"]
    if execution_mode is not None and mode != execution_mode:
        return None
    ref = row["reference_time"]
    if now < ref or now >= ref + timedelta(hours=1):
        return None
    result = {
        "run": row["run_id"],
        "reference_time": iso(ref),
        "valid_until": iso(ref + timedelta(hours=1)),
        "execution_mode": mode,
        "risk_cells_path": f"/api/v1/replays/{row['run_id']}/risk-cells",
    }
    if mode == "operational":
        with store._connect() as db:
            outputs = db.execute(
                "SELECT hazard,horizon_hours,layer_sha256,valid_from,valid_until,verified_at"
                " FROM vigia.run_outputs WHERE run_id=%s",
                (row["run_id"],),
            ).fetchall()
        if len(outputs) != 4 or any(
            not o["verified_at"] or not o["valid_from"] <= now < o["valid_until"] for o in outputs
        ):
            return None
        result["risk_cells_path"] = f"/api/v1/publications/{row['run_id']}/risk-cells"
        result["layers"] = [
            {
                "hazard": o["hazard"],
                "horizon_hours": o["horizon_hours"],
                "sha256": o["layer_sha256"],
            }
            for o in outputs
        ]
    return result


def read_layer(
    store, run: str, hazard: str, horizon: int, *, execution_mode=None, as_of=None
) -> bytes | None:
    with store._connect() as db:
        row = db.execute(
            "SELECT o.layer_uri, o.layer_sha256,r.execution_mode FROM vigia.run_outputs o JOIN "
            "vigia.engine_runs r USING(run_id) WHERE o.run_id=%s AND hazard=%s AND "
            "horizon_hours=%s AND r.status='validated' AND verified_at IS NOT NULL",
            (run, hazard, horizon),
        ).fetchone()
    if row is None:
        return None
    if execution_mode is not None and execution_mode != row["execution_mode"]:
        return None
    try:
        raw = store.objects.get(row["layer_uri"])
        if sha(raw) != row["layer_sha256"]:
            raise ValueError("Hash incorrecto.")
        meta = validate_risk_cells(load_json(raw), as_of=as_of)["metadata"]
        if (meta["run_id"], meta["hazard"], meta["horizon_hours"], meta["execution_mode"]) != (
            f"{run}-{hazard}-{horizon}h",
            hazard,
            horizon,
            row["execution_mode"],
        ):
            raise ValueError("La capa no corresponde a su publicación.")
        return raw
    except (OSError, ValueError) as error:
        raise StorageUnavailable(
            "El resultado publicado no está disponible o no conserva su integridad."
        ) from error


def refresh_shared(
    store, *, clock=utc_now, builder=None, execution_mode="historical_replay"
) -> dict:
    from .refresh import produce

    start = clock().replace(minute=0, second=0, microsecond=0)
    if execution_mode not in {"historical_replay", "operational"}:
        raise ValueError("Modo del ciclo no admitido.")
    key = "damas_pilot:" + ("operational:" if execution_mode == "operational" else "") + iso(start)
    token = str(uuid4())
    with store._connect() as db:
        claimed = db.execute(
            "INSERT INTO vigia.pipeline_cycles(cycle_key,status,worker,claim_token,lease_until)"
            " VALUES(%s,'claimed',%s,%s,clock_timestamp()+interval '20 minutes')"
            " ON CONFLICT(cycle_key) DO UPDATE SET status='claimed',"
            " attempts=pipeline_cycles.attempts+1,claimed_at=clock_timestamp(),finished_at=NULL,"
            " worker=EXCLUDED.worker,claim_token=EXCLUDED.claim_token,"
            " lease_until=EXCLUDED.lease_until"
            " WHERE pipeline_cycles.status='failed' OR (pipeline_cycles.status='claimed' AND"
            " (pipeline_cycles.lease_until IS NULL OR"
            " pipeline_cycles.lease_until<=clock_timestamp()))"
            " RETURNING cycle_key",
            (key, "worker-" + str(os.getpid()), token),
        ).fetchone()
        if not claimed:
            row = db.execute(
                "SELECT status,run_id FROM vigia.pipeline_cycles WHERE cycle_key=%s", (key,)
            ).fetchone()
            return {
                "status": "already_published" if row["status"] == "published" else "in_progress",
                "reference": iso(start),
                "run": row["run_id"],
            }
    # No connection/session is held during network requests or geoprocessing.
    try:
        actual, run, source = builder() if builder else produce(execution_mode=execution_mode)
        if instant(actual) != start or clock() >= start + timedelta(hours=1):
            raise ValueError("La captura pertenece a otra hora o ya venció.")
        return publish_bundle(
            store,
            REPO_ROOT / "data/evidence/preventive" / run,
            Path(source),
            cycle=key,
            claim_token=token,
            execution_mode=execution_mode,
            clock=clock,
        )
    except Exception as error:
        with store._connect() as db:
            changed = db.execute(
                "UPDATE vigia.pipeline_cycles SET status='failed',finished_at=clock_timestamp()"
                " WHERE cycle_key=%s AND claim_token=%s AND status='claimed' RETURNING cycle_key",
                (key, token),
            ).fetchone()
            if changed:
                db.execute(
                    "INSERT INTO vigia.pipeline_failures(cycle_key,stage,reason)"
                    " VALUES(%s,'capture_calculate_publish',%s)",
                    (key, type(error).__name__),
                )
        raise


def assert_cycle_owner(db, cycle, token):
    row = db.execute(
        "SELECT claim_token,status,lease_until>clock_timestamp() AS alive"
        " FROM vigia.pipeline_cycles WHERE cycle_key=%s FOR UPDATE",
        (cycle,),
    ).fetchone()
    if (
        not row
        or str(row["claim_token"]) != token
        or row["status"] != "claimed"
        or not row["alive"]
    ):
        raise ValueError("La reclamación del worker venció o fue reemplazada; no se publicó.")
