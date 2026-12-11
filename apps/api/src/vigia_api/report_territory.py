"""Pinned provincial reporting zones; independent of the preventive pilot."""

from functools import lru_cache

from .config import REPO_ROOT
from .timeutil import load_json


@lru_cache(maxsize=1)
def reporting_territory():
    return load_json((REPO_ROOT / "data/territory/report-zones.geojson").read_bytes())


@lru_cache(maxsize=1)
def reporting_cells():
    return frozenset(feature["id"] for feature in reporting_territory()["features"])
