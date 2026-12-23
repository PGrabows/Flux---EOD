"""openapi.yaml is hand-written (no YAML parser in the dependencies): paths, methods, required
fields and enums are read from the indentation-based structure, which this test also guards."""

import re
from pathlib import Path

import pytest
from werkzeug.exceptions import HTTPException

from app.errors import AppError
from app.schemas.auth import AuthSessionResponse, AuthUser
from app.schemas.department import DepartmentResponse
from app.schemas.user import UserResponse

OPENAPI = Path(__file__).resolve().parents[1] / "openapi.yaml"
# Every route under these prefixes must be documented; other documented routes must exist.
FULLY_DOCUMENTED_PREFIXES = ("/api/auth/", "/api/health", "/api/users", "/api/departments", "/api/documents", "/api/contractors")
# Generic HTTP errors the handlers can produce (snake_case of the status name).
HTTP_ERROR_CODES = {
    "bad_request",
    "not_found",
    "method_not_allowed",
    "request_entity_too_large",
    "unsupported_media_type",
    "not_implemented",
    "internal_error",
}


def _text() -> str:
    return OPENAPI.read_text(encoding="utf-8")


def _normalize(path: str) -> str:
    return path.rstrip("/") or "/"


def _documented_operations() -> set[tuple[str, str]]:
    paths_block = _text().split("\npaths:\n", 1)[1].split("\ncomponents:\n", 1)[0]
    operations, current = set(), None
    for line in paths_block.splitlines():
        if match := re.fullmatch(r"  (/\S+):", line):
            current = _normalize(match.group(1))
        elif (match := re.fullmatch(r"    (get|post|put|patch|delete):", line)) and current:
            operations.add((match.group(1).upper(), current))
    return operations


def _route_operations(app) -> set[tuple[str, str]]:
    operations = set()
    for rule in app.url_map.iter_rules():
        path = _normalize(re.sub(r"<(?:[^:>]+:)?([^>]+)>", r"{\1}", rule.rule))
        operations |= {(method, path) for method in rule.methods - {"HEAD", "OPTIONS"}}
    return operations


def _schema_block(name: str) -> str:
    text = _text().split("\n  schemas:\n", 1)[1]
    block = text.split(f"\n    {name}:\n", 1)[1]
    return re.split(r"\n    \S", block, maxsplit=1)[0]


def _required(name: str) -> set[str]:
    match = re.search(r"^      required: \[([^\]]*)\]$", _schema_block(name), flags=re.MULTILINE)
    return {item.strip() for item in match.group(1).split(",")}


def _aliases(model) -> set[str]:
    return {field.alias or name for name, field in model.model_fields.items()}


def _app_error_codes() -> set[str]:
    codes, pending = set(), [AppError]
    while pending:
        cls = pending.pop()
        pending.extend(cls.__subclasses__())
        codes.add(cls.code)
    return codes


def test_openapi_header():
    text = _text()

    assert text.startswith("openapi: 3.1.0\n")
    for reference in ("sessionCookie", "X-CSRF-Token", "Retry-After", "\n    Error:\n"):
        assert reference in text


def test_every_route_is_documented(app):
    routes = _route_operations(app)
    documented = _documented_operations()

    assert {
        ("POST", "/api/auth/login"),
        ("POST", "/api/auth/logout"),
        ("GET", "/api/auth/me"),
        ("POST", "/api/auth/password"),
        ("GET", "/api/users"),
        ("POST", "/api/users"),
        ("POST", "/api/users/{user_id}/unlock"),
    } <= documented
    assert {op for op in routes if op[1].startswith(FULLY_DOCUMENTED_PREFIXES)} <= documented
    assert documented <= routes


@pytest.mark.parametrize(
    "schema, model",
    [
        ("AuthSession", AuthSessionResponse),
        ("AuthUser", AuthUser),
        ("User", UserResponse),
        ("Department", DepartmentResponse),
    ],
)
def test_required_fields_match_pydantic_aliases(schema, model):
    assert _required(schema) == _aliases(model)


def test_error_code_enum_covers_all_codes():
    block = _schema_block("Error")
    enum = set(re.findall(r"^                - ([a-z_]+)$", block, flags=re.MULTILINE))

    assert _app_error_codes() | HTTP_ERROR_CODES <= enum


def test_http_error_codes_match_werkzeug_names():
    from app.errors import _snake_case

    names = {_snake_case(cls.__name__) for cls in HTTPException.__subclasses__()}
    assert HTTP_ERROR_CODES - {"internal_error"} <= names
