from __future__ import annotations

import argparse
import sys
from pathlib import Path

import httpx

from .config import REPO_ROOT, Settings
from .store import Store
from .pg_store import PgStore
from .timeutil import canonical, load_json


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Administración local del backend de Vigía.")
    sub = parser.add_subparsers(dest="command", required=True)
    serve = sub.add_parser("serve")
    serve.add_argument("--host", default="127.0.0.1")
    serve.add_argument("--port", type=int, default=8000)
    sub.add_parser("status")
    sub.add_parser("seed-demo")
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
    case = sub.add_parser("study-case")
    case.add_argument("--replay", type=Path)
    sub.add_parser("inspect-drainage")
    basin = sub.add_parser("basin-weather")
    basin.add_argument("--replay", type=Path)
    args = parser.parse_args(argv)
    try:
        config = Settings.from_env()
        if args.command == "refresh-pilot":
            from .refresh import refresh, watch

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
        store = PgStore(config.database_url) if config.database_url else Store(config.database)
        store.initialize()
        if args.command == "status":
            result = {"risk_mode": config.risk_mode, **store.counts()}
        elif args.command == "seed-demo":
            from .main import seed_demo

            result = {"execution_mode": "demo", "run_ids": seed_demo(store)}
        elif args.command == "import-risk":
            result = {"run_id": store.import_risk(load_json(args.path.read_bytes()))}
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
    except (ValueError, OSError, httpx.HTTPError) as error:
        print(str(error), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
