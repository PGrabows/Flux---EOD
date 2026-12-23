import json

import pytest
from sqlalchemy import event, select

from app import cli as cli_module
from app.extensions import db
from app.models.user import User
from app.models.workflow import AuditLog
from app.services.authorization_service import get_role_names
from tests.conftest import TEST_PASSWORD, login

NEW_USER = {"username": "Ewa.Wiśniewska", "displayName": "Ewa Wiśniewska", "email": "Ewa@Example.com",
            "password": "Strong-Battery-Horse-9", "roles": ["Author", "HR"]}


@pytest.fixture
def admin(app, make_user, clock):
    make_user("anna.admin", roles=("SysAdmin",))
    client = app.test_client()
    headers = {"X-CSRF-Token": login(client, "anna.admin").get_json()["csrfToken"]}
    return client, headers


@pytest.fixture
def viewer(app, make_user, clock):
    make_user("jan.viewer", roles=("Viewer",))
    client = app.test_client()
    headers = {"X-CSRF-Token": login(client, "jan.viewer").get_json()["csrfToken"]}
    return client, headers


def _error(response):
    return response.get_json()["error"]


def _audit(action):
    return db.session.scalars(select(AuditLog).where(AuditLog.action == action)).all()


# --- List ---------------------------------------------------------------------------------------


def test_list_without_trailing_slash_and_pagination(admin, make_user):
    client, _ = admin
    for name in ("adam.a", "beata.b", "cezary.c"):
        make_user(name, roles=("Author",))

    response = client.get("/api/users?limit=2&offset=1")

    assert response.status_code == 200  # no 308 redirect
    body = response.get_json()
    assert body["total"] == 4 and body["limit"] == 2 and body["offset"] == 1
    assert [item["username"] for item in body["items"]] == ["anna.admin", "beata.b"]
    assert body["items"][1]["roles"] == ["Author"]


@pytest.mark.parametrize("query", ["limit=0", "limit=201", "offset=-1", "limit=abc"])
def test_list_rejects_bad_pagination(admin, query):
    client, _ = admin

    assert _error(client.get(f"/api/users?{query}"))["code"] == "validation_error"


def test_list_uses_a_constant_number_of_queries(app, admin, make_user):
    client, _ = admin
    statements = []

    def count(*args, **kwargs):
        statements.append(1)

    def measure():
        statements.clear()
        event.listen(db.engine, "before_cursor_execute", count)
        try:
            assert client.get("/api/users").status_code == 200
        finally:
            event.remove(db.engine, "before_cursor_execute", count)
        return len(statements)

    few = measure()
    for index in range(10):
        make_user(f"user.number{chr(97 + index)}", roles=("Author", "Viewer"))
    assert measure() == few


# --- Create ---------------------------------------------------------------------------------------


def test_admin_creates_user_with_roles(admin):
    client, headers = admin

    response = client.post("/api/users", json=NEW_USER, headers=headers)

    assert response.status_code == 201
    body = response.get_json()
    assert body["username"] == "ewa.wisniewska" and body["email"] == "ewa@example.com"
    assert body["roles"] == ["Author", "HR"] and body["isLocked"] is False
    assert login(client.application.test_client(), "ewa.wisniewska", NEW_USER["password"]).status_code == 200
    entry = _audit("user.created")[0]
    assert json.loads(entry.details) == {"roles": ["Author", "HR"], "username": "ewa.wisniewska"}
    assert NEW_USER["password"] not in entry.details


def test_authorization_is_checked_before_the_body(viewer):
    client, headers = viewer

    for path in ("/api/users", "/api/users/x/roles"):
        for body in ({"data": "null", "content_type": "application/json"}, {"json": {}}):
            response = client.post(path, headers=headers, **body)
            assert response.status_code == 403 and _error(response)["code"] == "permission_denied"
    response = client.put("/api/users/x", headers=headers, data="null", content_type="application/json")
    assert _error(response)["code"] == "permission_denied"


@pytest.mark.parametrize(
    "changes, field",
    [
        ({"username": "jan"}, "username"),
        ({"username": "anna.admin"}, "username"),
        ({"password": "short"}, "password"),
        ({"password": "ewa.wisniewska-secret"}, "password"),
        ({"roles": ["Nope"]}, "roles"),
        ({"email": "not-an-email"}, "email"),
        ({"storagePath": "/etc/passwd"}, "storagePath"),
    ],
)
def test_create_validation_errors(admin, changes, field):
    client, headers = admin

    response = client.post("/api/users", json={**NEW_USER, **changes}, headers=headers)

    assert response.status_code == 422
    assert field in {detail["field"] for detail in _error(response)["details"]}


def test_create_with_null_body_is_422(admin):
    client, headers = admin

    response = client.post("/api/users", data="null", content_type="application/json", headers=headers)

    assert response.status_code == 422


def test_duplicate_email_is_rejected(admin):
    client, headers = admin
    client.post("/api/users", json=NEW_USER, headers=headers)

    response = client.post("/api/users", json={**NEW_USER, "username": "ewa.other"}, headers=headers)

    assert _error(response)["details"][0]["field"] == "email"


# --- Update ---------------------------------------------------------------------------------------


def test_update_fields_and_deactivate_revokes_sessions(app, admin, make_user):
    client, headers = admin
    target = make_user("jan.kowalski", roles=("Author",))
    target_client = app.test_client()
    login(target_client)

    response = client.put(
        f"/api/users/{target.id}", json={"displayName": "Jan K.", "email": None, "isActive": False}, headers=headers
    )

    assert response.status_code == 200
    body = response.get_json()
    assert body["displayName"] == "Jan K." and body["isActive"] is False
    assert _error(target_client.get("/api/auth/me"))["code"] == "session_expired"
    assert json.loads(_audit("user.updated")[0].details)["fields"] == ["display_name", "is_active"]
    assert login(app.test_client()).status_code == 403


@pytest.mark.parametrize(
    "body, status",
    [({"username": "x.y"}, 422), ({}, 422), ({"displayName": None}, 422), ({"isActive": "maybe"}, 422)],
)
def test_update_validation(admin, make_user, body, status):
    client, headers = admin
    target = make_user("jan.kowalski")

    assert client.put(f"/api/users/{target.id}", json=body, headers=headers).status_code == status


def test_update_unknown_user_is_404(admin):
    client, headers = admin

    assert _error(client.put("/api/users/nope", json={"displayName": "X"}, headers=headers))["code"] == "not_found"


# --- Roles ----------------------------------------------------------------------------------------


def test_assign_role_revokes_target_sessions(app, admin, make_user):
    client, headers = admin
    target = make_user("jan.kowalski", roles=("Author",))
    target_client = app.test_client()
    login(target_client)

    response = client.post(f"/api/users/{target.id}/roles", json={"role": "HR"}, headers=headers)

    assert response.status_code == 200 and response.get_json()["roles"] == ["Author", "HR"]
    assert _error(target_client.get("/api/auth/me"))["code"] == "session_expired"
    assert len(_audit("user.role.assigned")) == 1
    again = client.post(f"/api/users/{target.id}/roles", json={"role": "HR"}, headers=headers)
    assert again.status_code == 200 and len(_audit("user.role.assigned")) == 1


@pytest.mark.parametrize("body, field", [({"role": "Nope"}, "role"), ({}, "role"), ({"role_id": "x"}, "role_id")])
def test_assign_role_validation(admin, make_user, body, field):
    client, headers = admin
    target = make_user("jan.kowalski")

    response = client.post(f"/api/users/{target.id}/roles", json=body, headers=headers)

    assert response.status_code == 422
    assert field in {detail["field"] for detail in _error(response)["details"]}


# --- CLI ------------------------------------------------------------------------------------------


def test_cli_create_user_and_assign_role(app, rbac, monkeypatch):
    answers = [TEST_PASSWORD, TEST_PASSWORD]
    monkeypatch.setattr(cli_module.getpass, "getpass", lambda prompt="": answers.pop(0))
    runner = app.test_cli_runner()

    created = runner.invoke(
        args=["auth", "create-user", "--username", "jan.kowalski", "--display-name", "Jan Kowalski",
              "--role", "Author", "--role", "Viewer"]
    )
    assigned = runner.invoke(args=["auth", "assign-role", "--username", "jan.kowalski", "--role", "HR"])
    unknown = runner.invoke(args=["auth", "assign-role", "--username", "jan.kowalski", "--role", "Nope"])
    missing = runner.invoke(args=["auth", "assign-role", "--username", "nie.ma", "--role", "HR"])

    assert created.exit_code == 0, created.output
    assert assigned.exit_code == 0 and "Assigned HR" in assigned.output
    user = db.session.scalar(select(User).where(User.username == "jan.kowalski"))
    assert get_role_names(user) == ["Author", "HR", "Viewer"]
    assert unknown.exit_code != 0 and "Unknown role" in unknown.output
    assert missing.exit_code != 0 and "not found" in missing.output
    assert _audit("user.created")[0].actor == "cli" and _audit("user.role.assigned")[0].actor == "cli"


def test_cli_create_user_rejects_unknown_role_before_password(app, rbac):
    result = app.test_cli_runner().invoke(
        args=["auth", "create-user", "--username", "jan.kowalski", "--display-name", "Jan", "--role", "Nope"]
    )

    assert result.exit_code != 0 and "Unknown role" in result.output and "Password" not in result.output
