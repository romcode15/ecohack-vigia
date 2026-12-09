"""Loopback-only integration fixture. Uses saved real layers and a fixed test clock."""

import argparse
import sys
from datetime import timedelta
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "apps/api/src"))

from vigia_api.config import Settings
from vigia_api.main import create_app
from vigia_api.refresh import refresh
from vigia_api.timeutil import instant, load_json

parser = argparse.ArgumentParser()
parser.add_argument("--port", required=True, type=int)
parser.add_argument("--mode", choices=["operational", "demo"], required=True)
parser.add_argument("--database", required=True, type=Path)
args = parser.parse_args()
database = args.database.resolve()
if not database.is_relative_to(root / "tmp"):
    raise ValueError("Integration databases must be inside tmp/.")
catalog = load_json((root / "data/pilot/reproducible-inputs.json").read_bytes())
inputs = load_json((root / catalog["basin_capture"] / "inputs.json").read_bytes())
reference = inputs["reference_time"]
clock = lambda: instant(reference) + timedelta(minutes=15)
if args.mode == "operational":
    refresh(
        database,
        clock=clock,
        builder=lambda: (reference, catalog["basin_run"], catalog["basin_capture"]),
    )
import uvicorn

uvicorn.run(
    create_app(Settings(database=database, risk_mode=args.mode), clock=clock),
    host="127.0.0.1",
    port=args.port,
    log_level="warning",
)
