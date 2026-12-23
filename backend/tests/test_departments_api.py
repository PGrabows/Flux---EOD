import json

import pytest
from sqlalchemy import select

from app.extensions import db
from app.models.user import User
from app.models.workflow import AuditLog
from app.services.authorization_service import get_role_names
from tests.conftest import login


@pytest.fixture
def signed_in(app, make_user, clock):
    def factory(username, *roles):
        make_user(username, roles=roles)
        client = app.test_client()
        return client, {"X-CSRF-Token": login(client, username).get_json()["csrfToken"]}

    return factory


@pytest.fixture
def admin(signed_in):
    return signed_in("anna.admin", "SysAdmin")


def _create(admin, name):
    client, headers = admin
    return client.post("/api/departments", json={"name": name}, headers=headers)


def test_create_rename_and_list(admin):
    client, headers = admin
    created = _create(admin, "  Dział   prawny ")
    assert created.status_code == 201 and created.get_json()["name"] == "Dział prawny"
    _create(admin, "Administracja")
    url = f"/api/departments/{created.get_json()['id']}"

    assert client.put(url, json={"name": "Dział Prawny"}, headers=headers).status_code == 200
    items = client.get("/api/departments").get_json()["items"]
    assert [item["name"] for item in items] == ["Administracja", "Dział Prawny"]


def test_duplicate_name_ignores_case_also_for_polish_letters(admin):
    _create(admin, "Łączność")

    response = _create(admin, "łĄCZNOŚĆ")

    assert response.status_code == 422
    assert response.get_json()["error"]["details"][0]["field"] == "name"


def test_other_roles_cannot_manage_departments(signed_in):
    client, headers = signed_in("doc.manager", "DocManager")

    assert client.get("/api/departments").status_code == 403
    assert client.post("/api/departments", json={"name": "X"}, headers=headers).status_code == 403
    assert client.put("/api/departments/x", json={"name": "X"}, headers=headers).status_code == 403


def test_assign_and_clear_user_department(admin, make_user):
    client, headers = admin
    department = _create(admin, "IT").get_json()
    user_id = make_user("jan.kowalski").id
    url = f"/api/users/{user_id}"

    assigned = client.put(url, json={"departmentId": department["id"]}, headers=headers)
    assert assigned.get_json()["department"] == department
    unknown = client.put(url, json={"departmentId": "nope"}, headers=headers)
    assert unknown.status_code == 422 and unknown.get_json()["error"]["details"][0]["field"] == "departmentId"
    assert client.put(url, json={"departmentId": None}, headers=headers).get_json()["department"] is None


def test_create_user_with_department(admin):
    client, headers = admin
    department = _create(admin, "IT").get_json()
    body = {"username": "ewa.nowa", "displayName": "Ewa", "password": "Strong-Battery-Horse-9"}

    bad = client.post("/api/users", json={**body, "departmentId": "nope"}, headers=headers)
    good = client.post("/api/users", json={**body, "departmentId": department["id"]}, headers=headers)

    assert bad.status_code == 422
    assert good.status_code == 201 and good.get_json()["department"] == department


def test_remove_role_revokes_sessions_and_is_audited(app, admin, make_user):
    client, headers = admin
    user = make_user("jan.kowalski", roles=("Author", "HR"))
    other = app.test_client()
    login(other)
    url = f"/api/users/{user.id}/roles/HR"

    response = client.delete(url, headers=headers)

    assert response.status_code == 200 and response.get_json()["roles"] == ["Author"]
    assert other.get("/api/auth/me").status_code == 401
    entry = db.session.scalar(select(AuditLog).where(AuditLog.action == "user.role.removed"))
    assert json.loads(entry.details) == {"role": "HR", "username": "jan.kowalski"}
    assert client.delete(url, headers=headers).status_code == 404


def test_remove_role_needs_roles_assign(signed_in, make_user):
    client, headers = signed_in("doc.manager", "DocManager")
    user = make_user("jan.kowalski", roles=("Author",))

    assert client.delete(f"/api/users/{user.id}/roles/Author", headers=headers).status_code == 403
    assert get_role_names(user) == ["Author"]


def test_last_active_sysadmin_is_protected(admin, make_user):
    client, headers = admin
    admin_id = db.session.scalar(select(User.id).where(User.username == "anna.admin"))
    make_user("old.admin", roles=("SysAdmin",), is_active=False)  # inactive: does not count
    role_url, user_url = f"/api/users/{admin_id}/roles/SysAdmin", f"/api/users/{admin_id}"

    assert client.delete(role_url, headers=headers).status_code == 409
    assert client.put(user_url, json={"isActive": False}, headers=headers).status_code == 409

    make_user("second.admin", roles=("SysAdmin",))
    assert client.delete(role_url, headers=headers).status_code == 200
