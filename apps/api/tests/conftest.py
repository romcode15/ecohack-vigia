import pytest

from vigia_api.config import REPO_ROOT
from vigia_api.store import Store
from vigia_api.timeutil import load_json

EVIDENCE = REPO_ROOT / "data/evidence/open-meteo/2026-12-06T22-40-41-364Z"


@pytest.fixture
def store(tmp_path):
    instance = Store(tmp_path / "vigia.sqlite3")
    instance.initialize()
    return instance


@pytest.fixture
def risk_document():
    return load_json((REPO_ROOT / "fixtures/risk-cells/flood-24h.demo.geojson").read_bytes())


@pytest.fixture
def current_raw():
    return (EVIDENCE / "current.response.txt").read_bytes()


@pytest.fixture
def reference_inputs():
    return load_json((REPO_ROOT / "data/pilot/reproducible-inputs.json").read_bytes())
