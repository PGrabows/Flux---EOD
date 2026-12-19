import pytest

from app import create_app
from app.config import ConfigError, load_settings

VALID_SECRET = "a" * 64
PRODUCTION_ENV = {
    "SECRET_KEY": VALID_SECRET,
    "ALLOWED_ORIGINS": "https://fluxis.example.com, http://localhost:5173",
}


def test_valid_production_settings_and_defaults():
    settings = load_settings(PRODUCTION_ENV)

    assert settings.ALLOWED_ORIGINS == ["https://fluxis.example.com", "http://localhost:5173"]
    assert settings.AUTH_COOKIE_NAME == "fluxis_session"
    assert settings.AUTH_COOKIE_SECURE is True
    assert settings.SESSION_IDLE_TIMEOUT_MINUTES == 30
    assert settings.SESSION_TOUCH_INTERVAL_SECONDS == 60
    assert settings.LOGIN_MAX_FAILURES_PER_STAGE == 5
    assert settings.LOGIN_TEMPORARY_LOCK_MINUTES == 5
    assert settings.LOGIN_MAX_FAILURES_PER_IP == 30
    assert settings.LOGIN_IP_WINDOW_MINUTES == 15
    assert settings.TRUSTED_PROXY_HOPS == 0
    assert settings.GEMINI_API_KEY is None


def test_env_strings_are_parsed():
    settings = load_settings(
        {
            **PRODUCTION_ENV,
            "ALLOWED_ORIGINS": "http://localhost:5173",
            "AUTH_COOKIE_SECURE": "false",
            "TRUSTED_PROXY_HOPS": "2",
            "CORS_ORIGINS": "",
        }
    )

    assert settings.AUTH_COOKIE_SECURE is False
    assert settings.TRUSTED_PROXY_HOPS == 2
    assert settings.CORS_ORIGINS == []


@pytest.mark.parametrize("secret", [None, "", "short", "change-me-in-production"])
def test_rejects_missing_or_weak_secret_key_without_leaking_it(secret):
    env = {**PRODUCTION_ENV}
    env.pop("SECRET_KEY")
    if secret is not None:
        env["SECRET_KEY"] = secret

    with pytest.raises(ConfigError) as excinfo:
        load_settings(env)

    assert "SECRET_KEY" in str(excinfo.value)
    if secret:
        assert secret not in str(excinfo.value)


@pytest.mark.parametrize(
    "overrides",
    [
        {"ALLOWED_ORIGINS": ""},
        {"ALLOWED_ORIGINS": "https://fluxis.example.com/"},
        {"ALLOWED_ORIGINS": "fluxis.example.com"},
        {"TRUSTED_PROXY_HOPS": "-1"},
        {"TRUSTED_PROXY_HOPS": "abc"},
        {"AUTH_COOKIE_SECURE": "maybe"},
        {"SESSION_IDLE_TIMEOUT_MINUTES": "0"},
        {"AUTH_COOKIE_NAME": "bad name;"},
        # https origin but cookies without Secure (pentest I5)
        {"AUTH_COOKIE_SECURE": "false"},
    ],
)
def test_rejects_invalid_values(overrides):
    with pytest.raises(ConfigError):
        load_settings({**PRODUCTION_ENV, **overrides})


def test_create_app_refuses_to_start_with_invalid_config(monkeypatch):
    monkeypatch.delenv("SECRET_KEY", raising=False)
    monkeypatch.setenv("ALLOWED_ORIGINS", "http://localhost:5173")

    with pytest.raises(ConfigError):
        create_app()


def test_app_starts_without_gemini_api_key(monkeypatch, tmp_path):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    for name, value in PRODUCTION_ENV.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setenv("DATABASE_URI", f"sqlite:///{tmp_path / 'app.db'}")

    app = create_app()

    assert app.config["GEMINI_API_KEY"] is None
    assert app.test_client().get("/api/health").status_code == 200


def test_testing_config_uses_low_argon2_cost_and_insecure_cookie(app):
    assert app.config["TESTING"] is True
    assert app.config["AUTH_COOKIE_SECURE"] is False
    assert app.config["ARGON2_TIME_COST"] == 1
    assert app.config["ARGON2_MEMORY_COST"] == 8
    assert app.config["SQLALCHEMY_DATABASE_URI"].endswith("test.db")


def test_testing_flag_is_not_read_from_the_environment(monkeypatch):
    monkeypatch.setenv("TESTING", "true")
    monkeypatch.setenv("SECRET_KEY", "short")
    monkeypatch.setenv("ALLOWED_ORIGINS", "http://localhost:5173")

    with pytest.raises(ConfigError, match="SECRET_KEY"):
        create_app()
    assert load_settings({**PRODUCTION_ENV, "TESTING": "true"}).TESTING is False


def test_production_app_logs_fluxis_events_at_info(monkeypatch, tmp_path):
    import logging

    for name, value in PRODUCTION_ENV.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setenv("DATABASE_URI", f"sqlite:///{tmp_path / 'app.db'}")
    logger = logging.getLogger("fluxis")
    monkeypatch.setattr(logger, "handlers", [])
    monkeypatch.setattr(logger, "propagate", True)
    monkeypatch.setattr(logger, "level", logging.NOTSET)

    create_app()

    assert logger.level == logging.INFO and len(logger.handlers) == 1
