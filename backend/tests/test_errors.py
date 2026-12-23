import pytest
from pydantic import BaseModel, Field

from app.errors import AppError, NotFoundError


class _Body(BaseModel):
    password: str = Field(min_length=12)


class _LockedError(AppError):
    status_code = 423
    code = "account_temporarily_locked"
    message = "Locked."


@pytest.fixture
def error_client(app):
    def validation():
        _Body(password="secret")

    def not_found():
        raise NotFoundError()

    def locked():
        raise _LockedError(headers={"Retry-After": "120"})

    def boom():
        raise RuntimeError("internal detail")

    for rule, view in {"/_t/validation": validation, "/_t/nf": not_found, "/_t/locked": locked, "/_t/boom": boom}.items():
        # "health." endpoint prefix = public (no session needed) under the default-deny rule.
        app.add_url_rule(rule, f"health._test_{view.__name__}", view)
    return app.test_client()


def test_unknown_route_returns_common_404(client):
    response = client.get("/api/does-not-exist")

    assert response.status_code == 404
    assert response.get_json()["error"]["code"] == "not_found"
    assert response.get_json()["error"]["details"] is None


def test_wrong_method_returns_common_405_with_allow_header(client):
    response = client.delete("/api/health")

    assert response.status_code == 405
    assert response.get_json()["error"]["code"] == "method_not_allowed"
    assert "GET" in response.headers["Allow"]


def test_domain_error_maps_status_code_and_headers(error_client):
    response = error_client.get("/_t/locked")

    assert response.status_code == 423
    assert response.headers["Retry-After"] == "120"
    assert response.get_json() == {
        "error": {"code": "account_temporarily_locked", "message": "Locked.", "details": None}
    }
    assert error_client.get("/_t/nf").get_json()["error"]["code"] == "not_found"


def test_pydantic_validation_error_maps_to_422_without_echoing_input(error_client):
    response = error_client.get("/_t/validation")

    body = response.get_json()
    assert response.status_code == 422
    assert body["error"]["code"] == "validation_error"
    assert body["error"]["details"][0]["field"] == "password"
    assert "secret" not in response.get_data(as_text=True)


def test_unexpected_error_returns_500_without_details(error_client):
    response = error_client.get("/_t/boom")

    assert response.status_code == 500
    assert response.get_json()["error"]["code"] == "internal_error"
    assert "internal detail" not in response.get_data(as_text=True)


def test_deeply_nested_json_is_not_a_server_error(client):
    response = client.post("/api/auth/login", data=b"[" * 100_000, content_type="application/json")

    assert response.status_code < 500
