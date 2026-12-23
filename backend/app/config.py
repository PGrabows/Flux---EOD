"""Application configuration, validated at startup.

Values come from environment variables (``backend/.env`` is loaded by python-dotenv).
Invalid or missing values stop the app with a message that names the fields but
never echoes their values (``SECRET_KEY`` must not end up in logs).
"""

import os
from collections.abc import Mapping
from typing import Any
from urllib.parse import urlsplit

from argon2 import DEFAULT_MEMORY_COST, DEFAULT_PARALLELISM, DEFAULT_TIME_COST
from dotenv import load_dotenv
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator, model_validator

load_dotenv()

MIN_SECRET_KEY_BYTES = 32
INSECURE_SECRET_KEYS = {"change-me-in-production", "test-secret-key"}


class ConfigError(RuntimeError):
    """Raised when the configuration is missing or invalid."""


def _split_csv(value: Any) -> Any:
    if isinstance(value, str):
        return [item.strip() for item in value.split(",") if item.strip()]
    return value


class Settings(BaseModel):
    model_config = ConfigDict(extra="ignore", frozen=True)

    TESTING: bool = False
    FLASK_DEBUG: bool = False
    SECRET_KEY: str
    DATABASE_URI: str = "sqlite:///fluxis.db"
    UPLOAD_FOLDER: str = "/app/storage/uploads"
    # Uploads are refused (507) below this free space: the database may share the disk.
    STORAGE_MIN_FREE_MB: int = Field(500, ge=0)
    # Per user in 24 hours, so one account cannot fill the disk (deleting does not free space).
    UPLOAD_DAILY_LIMIT_MB: int = Field(1024, ge=1)
    # Empty = no CORS headers (frontend and API share an origin through nginx / the Vite proxy).
    CORS_ORIGINS: list[str] = []
    GEMINI_API_KEY: str | None = None
    GEMINI_MODEL: str = "gemini-3.8-flash"

    AUTH_COOKIE_NAME: str = Field("fluxis_session", pattern=r"^[A-Za-z0-9_-]{1,64}$")
    AUTH_COOKIE_SECURE: bool = True
    SESSION_IDLE_TIMEOUT_MINUTES: int = Field(30, ge=1, le=24 * 60)
    SESSION_TOUCH_INTERVAL_SECONDS: int = Field(60, ge=0, le=3600)
    LOGIN_MAX_FAILURES_PER_STAGE: int = Field(5, ge=1, le=100)
    LOGIN_TEMPORARY_LOCK_MINUTES: int = Field(5, ge=1, le=24 * 60)
    LOGIN_MAX_FAILURES_PER_IP: int = Field(30, ge=1, le=10_000)
    LOGIN_IP_WINDOW_MINUTES: int = Field(15, ge=1, le=24 * 60)
    ALLOWED_ORIGINS: list[str] = []
    TRUSTED_PROXY_HOPS: int = Field(0, ge=0, le=5)

    # Argon2id parameters (argon2-cffi defaults = RFC 9106 low-memory profile). Lowered only in tests.
    ARGON2_TIME_COST: int = Field(DEFAULT_TIME_COST, ge=1)
    ARGON2_MEMORY_COST: int = Field(DEFAULT_MEMORY_COST, ge=8)
    ARGON2_PARALLELISM: int = Field(DEFAULT_PARALLELISM, ge=1)

    _split_lists = field_validator("CORS_ORIGINS", "ALLOWED_ORIGINS", mode="before")(_split_csv)

    @field_validator("ALLOWED_ORIGINS")
    @classmethod
    def _validate_origins(cls, origins: list[str]) -> list[str]:
        for origin in origins:
            parts = urlsplit(origin)
            if (
                parts.scheme not in {"http", "https"}
                or not parts.netloc
                or parts.path
                or parts.query
                or parts.fragment
            ):
                raise ValueError("each origin must look like https://host[:port] (no path, no trailing slash)")
        return origins

    @model_validator(mode="after")
    def _validate_production_values(self) -> "Settings":
        if self.ARGON2_MEMORY_COST < 8 * self.ARGON2_PARALLELISM:
            raise ValueError("ARGON2_MEMORY_COST must be at least 8 * ARGON2_PARALLELISM")
        if self.TESTING:
            return self
        if len(self.SECRET_KEY.encode()) < MIN_SECRET_KEY_BYTES or self.SECRET_KEY in INSECURE_SECRET_KEYS:
            raise ValueError(
                f"SECRET_KEY must be a random value of at least {MIN_SECRET_KEY_BYTES} bytes "
                '(python -c "import secrets; print(secrets.token_hex(32))")'
            )
        if not self.ALLOWED_ORIGINS:
            raise ValueError("ALLOWED_ORIGINS must list at least one origin (e.g. http://localhost:5173)")
        if not self.AUTH_COOKIE_SECURE and any(origin.startswith("https://") for origin in self.ALLOWED_ORIGINS):
            raise ValueError("AUTH_COOKIE_SECURE must be true when ALLOWED_ORIGINS contains an https:// origin")
        return self


# Test defaults: low Argon2 cost, insecure cookies allowed, no Gemini. The test fixture
# overrides DATABASE_URI with a temporary SQLite file per test.
TEST_CONFIG: dict[str, Any] = {
    "SECRET_KEY": "test-secret-key",
    "DATABASE_URI": "sqlite://",
    "AUTH_COOKIE_SECURE": False,
    "ALLOWED_ORIGINS": ["http://localhost"],
    "ARGON2_TIME_COST": 1,
    "ARGON2_MEMORY_COST": 8,
    "ARGON2_PARALLELISM": 1,
    "STORAGE_MIN_FREE_MB": 0,
}


def load_settings(values: Mapping[str, Any], *, testing: bool = False) -> Settings:
    """Validate settings; empty strings count as "not set" (like ``KEY=`` in .env).

    TESTING is never read from ``values`` (an environment variable must not switch off the
    production checks); only ``create_app("testing")`` sets it.
    """
    data = {name: values[name] for name in Settings.model_fields if name in values and values[name] != ""}
    data["TESTING"] = testing
    try:
        return Settings(**data)
    except ValidationError as exc:
        problems = "; ".join(
            f"{'.'.join(str(part) for part in error['loc']) or 'config'}: {error['msg']}"
            for error in exc.errors(include_input=False, include_url=False)
        )
        raise ConfigError(f"Invalid configuration: {problems}") from None


def to_flask_config(settings: Settings) -> dict[str, Any]:
    config = settings.model_dump()
    config["DEBUG"] = config.pop("FLASK_DEBUG")
    config["SQLALCHEMY_DATABASE_URI"] = config.pop("DATABASE_URI")
    config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    # Whole request: a 16 MB file (storage_service.MAX_FILE_BYTES) plus multipart overhead.
    # Keep equal to client_max_body_size in infrastructure/nginx/nginx.conf.
    config["MAX_CONTENT_LENGTH"] = 17 * 1024 * 1024
    return config


def build_config(config_name: str = "default", overrides: Mapping[str, Any] | None = None) -> dict[str, Any]:
    testing = config_name == "testing"
    base: Mapping[str, Any] = TEST_CONFIG if testing else os.environ
    return to_flask_config(load_settings({**base, **(overrides or {})}, testing=testing))
