from __future__ import annotations

import argparse
import sys
from pathlib import Path

import httpx

from .config import REPO_ROOT, Settings
from .storage import open_storage
from .timeutil import canonical, iso, load_json, utc_now


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Administración local del backend de Vigía.")
    sub = parser.add_subparsers(dest="command", required=True)
    serve = sub.add_parser("serve")
    serve.add_argument("--host", default="127.0.0.1")
    serve.add_argument("--port", type=int, default=8000)
    sub.add_parser("status")
    alerts = sub.add_parser("evaluate-alerts")
    alerts.add_argument("--test-outbox", action="store_true")
    sub.add_parser("seed-demo")
    bootstrap = sub.add_parser("create-admin")
    bootstrap.add_argument("--username", required=True)
    risk_import = sub.add_parser("import-risk")
    risk_import.add_argument("path", type=Path)
    evidence = sub.add_parser("import-weather-evidence")
    evidence.add_argument(
        "--directory",
        type=Path,
        default=(REPO_ROOT / "data/evidence/open-meteo/2026-12-06T22-40-41-364Z"),
    )
    fetch = sub.add_parser("fetch-weather")
    fetch.add_argument("--point", default="alluriquin-anchor")
    sub.add_parser("terrain-probe")
    sub.add_parser("delineate-terrain")
    sub.add_parser("build-indices")
    cycle = sub.add_parser("refresh-pilot")
    cycle.add_argument("--watch", action="store_true")
    cycle.add_argument(
        "--execution-mode", choices=["operational", "historical_replay"], default="operational"
    )
    case = sub.add_parser("study-case")
    case.add_argument("--replay", type=Path)
    sub.add_parser("inspect-drainage")
    basin = sub.add_parser("basin-weather")
    basin.add_argument("--replay", type=Path)
    migrate_db = sub.add_parser("migrate-db")
    migrate_db.add_argument("--dry-run", action="store_true")
    sqlite_import = sub.add_parser("import-sqlite")
    sqlite_import.add_argument("--sqlite", type=Path, required=True)
    sqlite_import.add_argument(
        "--report-mode",
        action="append",
        required=True,
        choices=["real", "demonstration", "legacy_unclassified"],
    )
    sqlite_import.add_argument("--apply", action="store_true")
    publish = sub.add_parser("publish-replay")
    publish.add_argument("--run", type=Path, required=True)
    publish.add_argument("--inputs", type=Path, required=True)
    export = sub.add_parser("export-dataset")
    export.add_argument("--output", type=Path, required=True)
    export.add_argument("--start", required=True)
    export.add_argument("--until", required=True)
    export.add_argument("--zone")
    export.add_argument("--provider")
    export.add_argument(
        "--report-mode", default="real", choices=["real", "demonstration", "legacy_unclassified"]
    )
    export.add_argument(
        "--execution-mode",
        default="historical_replay",
        choices=["historical_replay", "operational", "demo"],
    )
    args = parser.parse_args(argv)
    try:
        config = Settings.from_env(
            component="worker"
            if args.command in {"refresh-pilot", "publish-replay", "build-indices", "basin-weather"}
            else "api"
        )
        if config.channel == "publico" and args.command == "seed-demo":
            raise ValueError("El canal público no permite sembrar demostraciones.")
        if args.command == "migrate-db":
            if config.database_url is None:
                raise ValueError("Define VIGIA_DATABASE_URL con la base PostgreSQL que se migrará.")
            from .migrations import migrate

            print(canonical(migrate(config.database_url, dry_run=args.dry_run)))
            return 0
        if args.command == "refresh-pilot":
            from .refresh import refresh, watch

            if config.database_url:
                import time

                from .publication import refresh_shared
                from .storage_errors import StorageUnavailable

                shared = open_storage(config)
                shared.initialize()
                while True:
                    try:
                        result = refresh_shared(shared, execution_mode=args.execution_mode)
                        if args.execution_mode == "operational":
                            from .alert_engine import reconcile

                            result["alerts"] = reconcile(shared)
                        print(canonical(result), flush=True)
                    except (ValueError, OSError, httpx.HTTPError, StorageUnavailable) as error:
                        if not args.watch:
                            raise
                        print(
                            canonical({"status": "retry_in_300s", "error": type(error).__name__}),
                            flush=True,
                        )
                    if not args.watch:
                        return 0
                    time.sleep(300)
            if args.execution_mode == "operational":
                raise ValueError(
                    "El ciclo operativo requiere PostgreSQL; "
                    "usa --execution-mode historical_replay para SQLite."
                )
            if args.watch:
                watch(config.database)
            else:
                print(canonical(refresh(config.database)))
            return 0
        if args.command == "study-case":
            from .historical_case import study_case

            print(canonical(study_case(args.replay)))
            return 0
        if args.command == "build-indices":
            from .preventive import build_indices

            print(canonical(build_indices()))
            return 0
        if args.command == "basin-weather":
            from .basin_weather import basin_weather

            print(canonical(basin_weather(args.replay)))
            return 0
        if args.command == "serve":
            import uvicorn

            from .main import create_app

            uvicorn.run(create_app(config), host=args.host, port=args.port)
            return 0
        if args.command == "delineate-terrain":
            from .terrain_build import build_terrain

            print(canonical(build_terrain()))
            return 0
        if args.command == "terrain-probe":
            from .terrain import probe_terrain

            print(canonical(probe_terrain()))
            return 0
        if args.command == "inspect-drainage":
            from .drainage import inspect_drainage

            print(canonical(inspect_drainage()))
            return 0
        store = open_storage(config)
        store.initialize()
        if args.command == "evaluate-alerts":
            if config.database_url is None:
                raise ValueError("El worker de avisos requiere publicaciones PostgreSQL.")
            from .alert_engine import reconcile
            from .notification_outbox import NotificationOutbox

            result = reconcile(store)
            if args.test_outbox:
                result["test_outbox"] = NotificationOutbox(store).drain_test(iso(utc_now()))
            print(canonical(result))
            return 0
        if args.command == "create-admin":
            import getpass

            from .governance import Governance

            first = getpass.getpass("Contraseña del administrador (12–128 caracteres): ")
            if first != getpass.getpass("Repetir contraseña: "):
                raise ValueError("Las contraseñas no coinciden.")
            print(canonical(Governance(store).create_user(args.username, first, iso(utc_now()))))
            return 0
        if args.command in {"publish-replay", "export-dataset"}:
            if config.database_url is None:
                raise ValueError("Este comando requiere PostgreSQL como destino.")
            if args.command == "publish-replay":
                from .publication import publish_bundle

                result = publish_bundle(
                    store, args.run, args.inputs, execution_mode="historical_replay"
                )
            else:
                from .dataset_export import export_dataset

                result = export_dataset(
                    store,
                    args.output,
                    start=args.start,
                    until=args.until,
                    zone=args.zone,
                    provider=args.provider,
                    report_mode=args.report_mode,
                    execution_mode=args.execution_mode,
                )
        elif args.command == "import-sqlite":
            if config.database_url is None:
                raise ValueError("La importación requiere PostgreSQL como destino.")
            from .sqlite_import import import_sqlite

            result = import_sqlite(store, args.sqlite, args.report_mode, apply=args.apply)
        elif args.command == "status":
            result = {"risk_mode": config.risk_mode, **store.counts()}
        elif args.command == "seed-demo":
            from .main import seed_demo

            result = {"execution_mode": "demo", "run_ids": seed_demo(store)}
        elif args.command == "import-risk":
            from .contracts import validate_risk_cells

            document = validate_risk_cells(load_json(args.path.read_bytes()))
            if config.channel == "publico" and document["metadata"]["execution_mode"] == "demo":
                raise ValueError("El canal público no permite importar demostraciones.")
            result = {"run_id": store.import_risk(document)}
        elif args.command == "import-weather-evidence":
            from .weather import import_weather_evidence

            captures = import_weather_evidence(store, args.directory)
            result = {
                "capture_ids": [item["capture_id"] for item in captures],
                "source": "saved_evidence",
                "risk_indices_generated": False,
            }
        elif args.command == "fetch-weather":
            from .weather import fetch_weather

            metadata, raw = fetch_weather(store, args.point)
            folder = REPO_ROOT / "data/evidence/backend-weather" / metadata["capture_id"]
            folder.mkdir(parents=True, exist_ok=True)
            (folder / "raw.json").write_bytes(raw)
            (folder / "capture.json").write_text(canonical(metadata) + "\n", encoding="utf-8")
            result = {"capture": metadata, "evidence_directory": str(folder.relative_to(REPO_ROOT))}
        else:
            raise ValueError("Comando no implementado.")
        print(canonical(result))
        return 0
    except (ValueError, OSError, RuntimeError, httpx.HTTPError) as error:
        print(str(error), file=sys.stderr)
        return 1
    except Exception as error:
        # Errores del driver de base de datos: sin detalles que puedan incluir credenciales.
        if type(error).__module__.startswith("psycopg"):
            print("No se pudo usar la base PostgreSQL: " + type(error).__name__, file=sys.stderr)
            return 1
        raise


if __name__ == "__main__":
    raise SystemExit(main())
