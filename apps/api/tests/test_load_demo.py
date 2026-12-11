import pytest

from vigia_api.load_demo import seed
from vigia_api.store import SQLiteStore


def test_load_demo_is_idempotent_and_does_not_mix_real(tmp_path):
    path = tmp_path / "load.sqlite3"
    assert seed(path, 10)["counts"]["citizen_reports"] == 10
    assert seed(path, 10)["counts"]["citizen_reports"] == 10
    assert seed(path, 20)["counts"]["citizen_reports_by_mode"] == {"demonstration": 20}
    store = SQLiteStore(path)
    with store.connection() as db:
        db.execute("UPDATE citizen_reports SET data_mode='real' WHERE rowid=1")
    with pytest.raises(ValueError, match="únicamente"):
        seed(path, 30)
    assert store.counts()["citizen_reports"] == 20
