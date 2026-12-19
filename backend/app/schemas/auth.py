from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from pydantic.alias_generators import to_camel

from app.services.password_service import MAX_PASSWORD_LENGTH
from app.utils.usernames import USERNAME_MAX_LENGTH


class LoginRequest(BaseModel):
    """Body of POST /api/auth/login. Unknown fields are ignored. The username format is not
    validated here: login must not reveal format rules."""

    model_config = ConfigDict(extra="ignore")

    username: Annotated[
        str, StringConstraints(strip_whitespace=True, to_lower=True, min_length=1, max_length=USERNAME_MAX_LENGTH)
    ]
    password: str = Field(min_length=1, max_length=MAX_PASSWORD_LENGTH)
    # Accepted and ignored for now (decision D1): the cookie is always a session cookie.
    remember: bool = False


class _CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class AuthUser(_CamelModel):
    id: str
    username: str
    display_name: str
    email: str | None
    roles: list[str]


class AuthSessionResponse(_CamelModel):
    """Body of POST /api/auth/login and GET /api/auth/me. Never contains the session token."""

    user: AuthUser
    permissions: list[str]
    csrf_token: str
    session_expires_at: datetime


class ChangePasswordRequest(BaseModel):
    """Body of POST /api/auth/password (camelCase). The password policy is checked in the service."""

    model_config = ConfigDict(extra="ignore", alias_generator=to_camel, populate_by_name=True)

    current_password: str = Field(min_length=1, max_length=MAX_PASSWORD_LENGTH)
    new_password: str = Field(min_length=1, max_length=MAX_PASSWORD_LENGTH)
