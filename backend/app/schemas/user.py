from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from pydantic.alias_generators import to_camel

from app.schemas.department import DepartmentResponse
from app.services.password_service import MAX_PASSWORD_LENGTH

DisplayName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
# Informational only (never used for login); a minimal shape check, no extra dependency.
Email = Annotated[
    str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
]
RoleCode = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class _CamelRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", alias_generator=to_camel, populate_by_name=True)


class CreateUserRequest(_CamelRequest):
    """Body of POST /api/users/ (local account). The username is transliterated and validated
    as ``firstname.lastname`` by the service; the password policy is checked there too."""

    username: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
    display_name: DisplayName
    email: Email | None = None
    password: str = Field(min_length=1, max_length=MAX_PASSWORD_LENGTH)
    roles: list[RoleCode] = Field(default_factory=list, max_length=20)
    department_id: str | None = None


class UpdateUserRequest(_CamelRequest):
    """Body of PUT /api/users/{id}: only these fields; ``email: null`` clears the e-mail and
    ``departmentId: null`` the department."""

    display_name: DisplayName | None = None
    email: Email | None = None
    is_active: bool | None = None
    department_id: str | None = None


class AssignRoleRequest(_CamelRequest):
    role: RoleCode


class ListUsersQuery(BaseModel):
    model_config = ConfigDict(extra="ignore")

    limit: int = Field(50, ge=1, le=200)
    offset: int = Field(0, ge=0)


class UserResponse(BaseModel):
    """User in /api/users responses (camelCase). Lock fields come from ``login_lockouts``:
    ``lockedAt`` is set for a permanent lock, ``lockedUntil`` for an active temporary lock."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    id: str
    username: str
    display_name: str
    email: str | None
    auth_source: str
    is_active: bool
    department: DepartmentResponse | None
    roles: list[str]
    last_login_at: datetime | None
    is_locked: bool
    locked_at: datetime | None
    locked_until: datetime | None
