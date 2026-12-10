import pytest
from pydantic import ValidationError

from klara.config import _DEV_JWT_SECRET, Settings

STRONG = "x" * 48


@pytest.mark.parametrize("env", ["production", "staging"])
def test_default_secret_refuses_to_boot_outside_dev(monkeypatch, env):
    monkeypatch.setenv("APP_ENV", env)
    monkeypatch.setenv("AUTH_JWT_SECRET", _DEV_JWT_SECRET)
    with pytest.raises(ValidationError, match="AUTH_JWT_SECRET"):
        Settings()


def test_short_secret_refuses_to_boot_in_production(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("AUTH_JWT_SECRET", "too-short")
    with pytest.raises(ValidationError, match="AUTH_JWT_SECRET"):
        Settings()


def test_real_secret_boots_in_production(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("AUTH_JWT_SECRET", STRONG)
    assert Settings().auth_jwt_secret == STRONG


def test_dev_keeps_the_default(monkeypatch):
    monkeypatch.setenv("APP_ENV", "development")
    monkeypatch.delenv("AUTH_JWT_SECRET", raising=False)
    assert Settings().auth_jwt_secret == _DEV_JWT_SECRET
