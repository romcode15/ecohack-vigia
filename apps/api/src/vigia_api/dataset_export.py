"""Dataset versionado de resultados, lluvia de modelo y declaraciones ciudadanas separadas."""

from __future__ import annotations

import csv
import hashlib
from pathlib import Path

import h3

from .publication import read_layer
from .timeutil import canonical, instant, iso, load_json, utc_now


def export_dataset(
    store,
    output: Path,
    *,
    start: str,
    until: str,
    zone: str | None = None,
    provider: str | None = None,
    report_mode: str = "real",
    execution_mode: str = "historical_replay",
) -> dict:
    begin, end = instant(start), instant(until)
    if begin >= end or report_mode not in {"real", "demonstration", "legacy_unclassified"}:
        raise ValueError("Periodo o modo de reporte no válido.")
    if execution_mode not in {"historical_replay", "operational", "demo"}:
        raise ValueError("Modo de ejecución no válido.")
    if zone and (not h3.is_valid_cell(zone) or h3.get_resolution(zone) not in {7, 8}):
        raise ValueError("La zona debe ser una celda H3 r7 o r8.")
    if output.exists():
        raise ValueError("El destino debe ser una carpeta nueva para conservar cada versión.")

    def selected(cell: str | None) -> bool:
        return (
            zone is None
            or cell is not None
            and (
                cell == zone
                or h3.cell_to_parent(cell, min(h3.get_resolution(cell), h3.get_resolution(zone)))
                == h3.cell_to_parent(zone, min(h3.get_resolution(cell), h3.get_resolution(zone)))
            )
        )

    with store._connect() as db:
        runs = db.execute(
            "SELECT * FROM vigia.engine_runs WHERE reference_time >= %s AND "
            "reference_time < %s AND execution_mode=%s AND status='validated' ORDER "
            "BY reference_time, run_id",
            (begin, end, execution_mode),
        ).fetchall()
        reports = db.execute(
            "SELECT r.report_id,r.hazard,r.cell_id,r.reported_at,r.received_at,r.data_mode, "
            "r.review_status,COALESCE(p.status,'pending') AS publication_status "
            "FROM vigia.citizen_reports r LEFT JOIN vigia.report_publications p "
            "ON p.report_id=r.report_id WHERE r.received_at >= %s AND "
            "r.received_at < %s AND r.data_mode=%s ORDER BY r.received_at,r.report_id",
            (begin, end, report_mode),
        ).fetchall()
    rows, rain, sources = [], [], {}
    for run in runs:
        documents = []
        for hazard in ("flood", "landslide"):
            for horizon in (6, 24):
                raw = read_layer(store, run["run_id"], hazard, horizon)
                if raw is None:
                    raise ValueError("La exportación no admite ejecuciones incompletas.")
                document = load_json(raw)
                if provider and not any(
                    provider.casefold() in s["provider"].casefold()
                    for s in document["metadata"]["sources"]
                ):
                    continue
                documents.append(document)
        if not documents:
            continue
        source_entries = run["inputs"]
        for name, entry in source_entries.items():
            raw = store.objects.get(entry["uri"])
            if hashlib.sha256(raw).hexdigest() != entry["sha256"]:
                raise ValueError("Una fuente del dataset no coincide con su hash.")
            sources[entry["sha256"]] = {"name": name, **entry}
        inputs = load_json(store.objects.get(source_entries["inputs.json"]["uri"]))
        # Una fila por celda meteorológica efectiva/ventana/referencia. No repetirla
        # como si cada hexágono tuviera una medición independiente.
        for grid, values in sorted(inputs["grids"].items()):
            for window, value in sorted(values["windows"].items()):
                rain.append(
                    {
                        "run_id": run["run_id"],
                        "reference_time": iso(run["reference_time"]),
                        "model_grid": grid,
                        "window": window,
                        "total_mm": value["total_mm"],
                        "quality_json": canonical(value),
                        "nature": "captured_model_series",
                        "inputs_sha256": source_entries["inputs.json"]["sha256"],
                    }
                )
        for document in documents:
            m = document["metadata"]
            for cell in document["features"]:
                if not selected(cell["id"]):
                    continue
                p = cell["properties"]
                rows.append(
                    {
                        "run_id": run["run_id"],
                        "cell_id": cell["id"],
                        "reference_time": m["reference_time"],
                        "hazard": m["hazard"],
                        "horizon_hours": m["horizon_hours"],
                        "index": p["index"],
                        "level": p["level"],
                        "quality_json": canonical(p["quality"]),
                        "execution_mode": m["execution_mode"],
                        "code_version": run["code_version"],
                        "design_sha256": run["design_sha256"],
                        "sources_json": canonical(m["sources"]),
                    }
                )
    declarations = [
        {
            **r,
            "reported_at": iso(r["reported_at"]),
            "received_at": iso(r["received_at"]),
            "nature": "unverified_citizen_declaration",
        }
        for r in reports
        if selected(r["cell_id"])
    ]
    output.mkdir(parents=True, exist_ok=False)
    tables = [
        (
            "risk-cells.csv",
            rows,
            [
                "run_id",
                "cell_id",
                "reference_time",
                "hazard",
                "horizon_hours",
                "index",
                "level",
                "quality_json",
                "execution_mode",
                "code_version",
                "design_sha256",
                "sources_json",
            ],
        ),
        (
            "model-rainfall.csv",
            rain,
            [
                "run_id",
                "reference_time",
                "model_grid",
                "window",
                "total_mm",
                "quality_json",
                "nature",
                "inputs_sha256",
            ],
        ),
        (
            "citizen-declarations.csv",
            declarations,
            [
                "report_id",
                "hazard",
                "cell_id",
                "reported_at",
                "received_at",
                "data_mode",
                "review_status",
                "publication_status",
                "nature",
            ],
        ),
    ]
    files = {}
    counts = {}
    for name, content, columns in tables:
        path = output / name
        with path.open("w", newline="", encoding="utf-8") as file:
            writer = csv.DictWriter(file, fieldnames=columns, lineterminator="\n")
            writer.writeheader()
            writer.writerows(content)
        files[name] = hashlib.sha256(path.read_bytes()).hexdigest()
        counts[name] = len(content)
    originals = output / "sources"
    originals.mkdir()
    for digest, entry in sources.items():
        raw = store.objects.get(entry["uri"])
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError("Una fuente cambió durante la exportación.")
        (originals / digest).write_bytes(raw)
        files["sources/" + digest] = digest
    selection = {
        "start_inclusive": iso(begin),
        "until_exclusive": iso(end),
        "zone": zone,
        "provider": provider,
        "report_mode": report_mode,
        "execution_mode": execution_mode,
    }
    version = hashlib.sha256(
        canonical({"selection": selection, "files": files}).encode()
    ).hexdigest()
    manifest = {
        "version": version,
        "selection": selection,
        "created_at": iso(utc_now()),
        "files": files,
        "row_counts": counts,
        "sources": sources,
        "notice": (
            "Resultados exploratorios y lluvia de modelo. Los reportes son declaraciones "
            "sin verificar, nunca etiquetas de validación. Vacío en total_mm/index "
            "significa dato ausente, no cero."
        ),
    }
    raw_manifest = (canonical(manifest) + "\n").encode()
    (output / "manifest.json").write_bytes(raw_manifest)
    # Guardar también tablas exportadas y manifiesto en objetos, fuera de la carpeta del comando.
    for name in files:
        store.objects.put((output / name).read_bytes())
    uri = store.objects.put(raw_manifest)
    export_id = hashlib.sha256(raw_manifest).hexdigest()
    with store._connect() as db:
        db.execute(
            "INSERT INTO vigia.dataset_exports(export_id, version, selection, "
            "sources, manifest_uri, manifest_sha256, row_counts) VALUES(%s, %s, %s, "
            "%s, %s, %s, %s) ON CONFLICT(export_id) DO NOTHING",
            (
                export_id,
                version,
                canonical(selection),
                canonical(sources),
                uri,
                hashlib.sha256(raw_manifest).hexdigest(),
                canonical(counts),
            ),
        )
    return {
        "export_id": export_id,
        "version": version,
        "output": str(output),
        "row_counts": counts,
        "manifest_sha256": hashlib.sha256(raw_manifest).hexdigest(),
    }
