import pytest

from vigia_api.acceptance import accept


@pytest.mark.parametrize(
    "url",
    [
        "postgresql://user:secret@localhost/vigia_dev",
        "postgresql://user:secret@db.example.test/vigia_test_h10_case",
        "mysql://user:secret@localhost/vigia_test_h10_case",
    ],
)
def test_acceptance_refuses_development_remote_or_wrong_engine(url, tmp_path):
    with pytest.raises(ValueError) as error:
        accept(url, [], tmp_path / "result.json", tmp_path / "objects")
    assert "secret" not in str(error.value)
    assert not list(tmp_path.iterdir())
