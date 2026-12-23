"""All audit events from AUTH_BACKEND_PLAN §3.6 are written and contain no secrets."""

from sqlalchemy import select

from app import cli as cli_module
from app.extensions import db
from app.models.user import User
from app.models.workflow import AuditLog
from tests.conftest import TEST_PASSWORD, login

NEW_PASSWORD = "Another-Horse-Battery-43"
ADMIN_PASSWORD = "Root-Horse-Battery-44"
EVENTS = {
    "auth.login.success",
    "auth.login.failure",
    "auth.logout",
    "auth.lockout.temporary",
    "auth.lockout.permanent",
    "auth.account.unlocked",
    "auth.password.changed",
    "auth.session.revoked",
    "auth.admin.created",
}


def test_all_auth_events_are_audited_without_secrets(app, make_user, clock, caplog, monkeypatch):
    caplog.set_level("DEBUG")
    secrets = [TEST_PASSWORD, NEW_PASSWORD, ADMIN_PASSWORD, "wrong-password"]

    answers = [ADMIN_PASSWORD, ADMIN_PASSWORD]
    monkeypatch.setattr(cli_module.getpass, "getpass", lambda prompt="": answers.pop(0))
    created = app.test_cli_runner().invoke(
        args=["auth", "create-admin", "--username", "anna.admin", "--display-name", "Anna Admin"]
    )
    assert created.exit_code == 0, created.output
    user = make_user("jan.kowalski", roles=("Author",))

    first, second = app.test_client(), app.test_client()
    for client in (first, second):
        response = login(client)
        secrets += [client.get_cookie("fluxis_session", path="/api").value, response.get_json()["csrfToken"]]
    csrf = {"X-CSRF-Token": secrets[-1]}
    changed = second.post(
        "/api/auth/password", json={"currentPassword": TEST_PASSWORD, "newPassword": NEW_PASSWORD}, headers=csrf
    )
    assert changed.status_code == 200
    csrf = {"X-CSRF-Token": changed.get_json()["csrfToken"]}
    secrets += [second.get_cookie("fluxis_session", path="/api").value, csrf["X-CSRF-Token"]]
    assert second.post("/api/auth/logout", headers=csrf).status_code == 204

    attacker = app.test_client()
    for _ in range(5):
        login(attacker, password="wrong-password")
    clock.advance(minutes=5)
    for _ in range(5):
        login(attacker, password="wrong-password")

    admin = app.test_client()
    admin_login = login(admin, "anna.admin", ADMIN_PASSWORD)
    secrets += [admin.get_cookie("fluxis_session", path="/api").value, admin_login.get_json()["csrfToken"]]
    assert admin.post(
        f"/api/users/{user.id}/unlock", headers={"X-CSRF-Token": admin_login.get_json()["csrfToken"]}
    ).status_code == 204

    entries = db.session.scalars(select(AuditLog)).all()
    assert EVENTS <= {entry.action for entry in entries}
    secrets += [stored.password_hash for stored in db.session.scalars(select(User))]
    dump = "\n".join(
        f"{e.action} {e.details} {e.resource_id} {e.actor} {e.user_id} {e.ip_address}" for e in entries
    ) + caplog.text
    for secret in secrets:
        assert secret and secret not in dump
    assert "auth.lockout.permanent" in caplog.text  # audit events are also logged
