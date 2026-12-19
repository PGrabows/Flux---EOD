import json
import re

import pytest
from argon2 import PasswordHasher
from sqlalchemy import select

from app.extensions import db
from app.models.auth import UserSession
from app.models.user import User
from app.models.workflow import AuditLog
from app.services import password_service
from tests.conftest import TEST_PASSWORD, login

COOKIE = "fluxis_session"


def _set_cookie_header(response) -> str:
    headers = [value for value in response.headers.getlist("Set-Cookie") if value.startswith(f"{COOKIE}=")]
    assert len(headers) == 1
    return headers[0]


def _token(response) -> str:
    return re.match(rf"{COOKIE}=([^;]*)", _set_cookie_header(response)).group(1)


@pytest.fixture
def user(make_user, clock):
    return make_user("jan.kowalski", roles=("Author",), display_name="Jan Kowalski", email="jan@example.com")


def test_login_success_sets_session_cookie_and_returns_context(client, user, clock):
    response = login(client, "  Jan.Kowalski ")

    assert response.status_code == 200
    body = response.get_json()
    assert body["user"] == {
        "id": user.id,
        "username": "jan.kowalski",
        "displayName": "Jan Kowalski",
        "email": "jan@example.com",
        "roles": ["Author"],
    }
    assert "documents:upload" in body["permissions"] and "users:view" not in body["permissions"]
    assert body["csrfToken"]
    assert body["sessionExpiresAt"] == "2026-12-17T12:30:00Z"
    cookie = _set_cookie_header(response)
    token = _token(response)
    assert "HttpOnly" in cookie and "SameSite=Lax" in cookie and "Path=/api" in cookie
    assert "Max-Age" not in cookie and "Expires" not in cookie
    assert "Secure" not in cookie  # AUTH_COOKIE_SECURE=false in tests
    assert token not in response.get_data(as_text=True)
    assert response.headers["Cache-Control"] == "no-store"
    assert db.session.get(User, user.id).last_login_at == clock.now


def test_secure_cookie_when_configured(app, client, user):
    app.config["AUTH_COOKIE_SECURE"] = True

    assert "Secure" in _set_cookie_header(login(client))


def test_remember_is_accepted_and_ignored(client, user):
    response = login(client, remember=True, unknownField="x")

    assert response.status_code == 200
    assert "Max-Age" not in _set_cookie_header(response)


def test_email_may_be_null(client, make_user):
    make_user("anna.nowak", roles=())

    body = login(client, "anna.nowak").get_json()

    assert body["user"]["email"] is None and body["user"]["roles"] == [] and body["permissions"] == []


def test_wrong_password_and_unknown_user_are_identical(client, user):
    wrong = login(client, password="wrong-password")
    unknown = login(client, "nie.istnieje", password="wrong-password")

    assert wrong.status_code == unknown.status_code == 401
    assert wrong.get_data() == unknown.get_data()
    assert wrong.get_json()["error"]["code"] == "invalid_credentials"
    assert sorted(wrong.headers.items()) == sorted(unknown.headers.items())
    assert "Set-Cookie" not in wrong.headers


def test_inactive_account(client, make_user):
    make_user("jan.kowalski", is_active=False)

    correct = login(client)
    wrong = login(client, password="wrong-password")

    assert correct.status_code == 403 and correct.get_json()["error"]["code"] == "account_inactive"
    assert wrong.status_code == 401


def test_ldap_user_cannot_log_in_yet(client, make_user):
    make_user("jan.kowalski", auth_source="ldap", password=None)

    assert login(client).status_code == 401


@pytest.mark.parametrize(
    "body",
    [None, [], {"username": "", "password": "x"}, {"username": "jan.kowalski"}, {"username": "a" * 65, "password": "x"},
     {"username": "jan.kowalski", "password": "x" * 1025}, {"username": "jan.kowalski", "password": 123}],
)
def test_invalid_body_returns_422(client, user, body):
    response = client.post("/api/auth/login", json=body) if body is not None else client.post("/api/auth/login", data="x")

    assert response.status_code == 422
    assert response.get_json()["error"]["code"] == "validation_error"
    assert response.headers["Cache-Control"] == "no-store"


def test_each_login_issues_a_new_token(client, user):
    assert _token(login(client)) != _token(login(client))


def test_password_is_rehashed_when_parameters_change(client, make_user):
    user = make_user()
    old_hash = PasswordHasher(time_cost=2, memory_cost=16, parallelism=1).hash(TEST_PASSWORD)
    user.password_hash = old_hash
    db.session.commit()

    assert login(client).status_code == 200
    new_hash = db.session.get(User, user.id).password_hash
    assert new_hash != old_hash and not password_service.needs_rehash(new_hash)


def test_me_without_cookie(client):
    response = client.get("/api/auth/me")

    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "not_authenticated"
    assert response.headers["Cache-Control"] == "no-store"


def test_me_returns_same_body_as_login(client, user):
    login_body = login(client).get_json()

    response = client.get("/api/auth/me")

    assert response.status_code == 200
    assert response.get_json() == login_body


def test_me_with_expired_session(client, user, clock):
    login(client)
    clock.advance(minutes=31)

    response = client.get("/api/auth/me")

    assert response.status_code == 401
    assert response.get_json()["error"]["code"] == "session_expired"
    assert "Max-Age=0" in _set_cookie_header(response)


def test_me_slides_session_expiry(client, user, clock):
    login(client)
    clock.advance(minutes=20)

    assert client.get("/api/auth/me").get_json()["sessionExpiresAt"] == "2026-12-17T12:50:00Z"


def test_logout_revokes_session_and_clears_cookie(client, user):
    csrf = login(client).get_json()["csrfToken"]
    cookie = client.get_cookie(COOKIE, path="/api").value

    response = client.post("/api/auth/logout", headers={"X-CSRF-Token": csrf})

    assert response.status_code == 204 and response.get_data() == b""
    cleared = _set_cookie_header(response)
    assert "Max-Age=0" in cleared and "Path=/api" in cleared and "HttpOnly" in cleared
    assert db.session.scalar(select(UserSession)).revoked_at is not None

    client.set_cookie(COOKIE, cookie, path="/api")
    reused = client.get("/api/auth/me")
    assert reused.status_code == 401 and reused.get_json()["error"]["code"] == "session_expired"


def test_logout_without_session(client):
    assert client.post("/api/auth/logout").get_json()["error"]["code"] == "not_authenticated"


def test_logout_with_expired_session_clears_cookie(client, user, clock):
    login(client)
    clock.advance(minutes=31)

    response = client.post("/api/auth/logout")

    assert response.status_code == 401 and response.get_json()["error"]["code"] == "session_expired"
    assert "Max-Age=0" in _set_cookie_header(response)


def test_users_routes_require_session_and_permission(client, make_user, clock):
    for method, path in [("get", "/api/users/"), ("get", "/api/users/x"), ("post", "/api/users/"),
                         ("put", "/api/users/x"), ("post", "/api/users/x/roles")]:
        response = getattr(client, method)(path, json={})
        assert response.status_code == 401, path
        assert response.get_json()["error"]["code"] == "not_authenticated"

    make_user("jan.viewer", roles=("Viewer",))
    login(client, "jan.viewer")
    assert client.get("/api/users/").get_json()["error"]["code"] == "permission_denied"

    make_user("anna.admin", roles=("SysAdmin",))
    login(client, "anna.admin")
    assert client.get("/api/users/").status_code == 200


def test_health_stays_public_and_ignores_cookies(client):
    client.set_cookie(COOKIE, "garbage", path="/api")

    response = client.get("/api/health")

    assert response.status_code == 200
    assert "Set-Cookie" not in response.headers


def test_audit_entries_contain_no_secrets(client, user, caplog):
    caplog.set_level("DEBUG")
    token = _token(login(client))
    csrf = client.get("/api/auth/me").get_json()["csrfToken"]
    login(client, password="wrong-password")
    login(client, "nie.istnieje", password="wrong-password")
    client.post("/api/auth/logout", headers={"X-CSRF-Token": csrf})

    entries = db.session.scalars(select(AuditLog).order_by(AuditLog.created_at)).all()
    actions = [entry.action for entry in entries]
    assert actions.count("auth.login.success") == 1
    assert actions.count("auth.login.failure") == 2
    assert actions.count("auth.logout") == 1
    unknown = next(e for e in entries if e.action == "auth.login.failure" and e.user_id is None)
    assert json.loads(unknown.details)["username"] == "nie.istnieje"
    stored_hash = db.session.get(User, user.id).password_hash
    dump = " ".join(f"{e.details} {e.resource_id} {e.actor}" for e in entries) + caplog.text
    for secret in (TEST_PASSWORD, "wrong-password", token, csrf, stored_hash):
        assert secret not in dump
