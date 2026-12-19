import json

import pytest
from sqlalchemy import select

from app import cli as cli_module
from app.extensions import db
from app.models.user import User
from app.models.workflow import AuditLog
from app.services.authorization_service import get_role_names
from tests.conftest import TEST_PASSWORD


@pytest.fixture
def prompts(monkeypatch):
    answers = []
    monkeypatch.setattr(cli_module.getpass, "getpass", lambda prompt="": answers.pop(0))
    return answers


def _invoke(app, *args):
    return app.test_cli_runner().invoke(args=["auth", "create-admin", *args])


def test_creates_sysadmin_and_audits_without_secrets(app, rbac, prompts):
    prompts.extend([TEST_PASSWORD, TEST_PASSWORD])

    result = _invoke(app, "--username", "Łukasz.Żak", "--display-name", "Łukasz Żak", "--email", "LZ@example.com")

    assert result.exit_code == 0, result.output
    user = db.session.scalar(select(User).where(User.username == "lukasz.zak"))
    assert user.display_name == "Łukasz Żak" and user.email == "lz@example.com"
    assert user.auth_source == "local" and user.password_changed_at is not None
    assert get_role_names(user) == ["SysAdmin"]
    entry = db.session.scalar(select(AuditLog).where(AuditLog.action == "auth.admin.created"))
    assert entry.actor == "cli" and entry.resource_id == user.id
    assert json.loads(entry.details) == {"roles": ["SysAdmin"], "username": "lukasz.zak"}
    assert TEST_PASSWORD not in entry.details and user.password_hash not in entry.details
    assert TEST_PASSWORD not in result.output


def test_refuses_existing_username(app, make_user, prompts):
    make_user("jan.kowalski")

    result = _invoke(app, "--username", "jan.kowalski", "--display-name", "Jan Kowalski")

    assert result.exit_code != 0 and "already exists" in result.output


@pytest.mark.parametrize("username", ["jan", "jan.kowalski@x", ".kowalski"])
def test_refuses_invalid_username(app, rbac, prompts, username):
    result = _invoke(app, "--username", username, "--display-name", "X")

    assert result.exit_code != 0 and "firstname.lastname" in result.output


def test_refuses_weak_or_mismatched_password(app, rbac, prompts):
    prompts.extend(["short"])
    weak = _invoke(app, "--username", "jan.kowalski", "--display-name", "Jan Kowalski")
    prompts.extend([TEST_PASSWORD, TEST_PASSWORD + "x"])
    mismatch = _invoke(app, "--username", "jan.kowalski", "--display-name", "Jan Kowalski")

    assert weak.exit_code != 0 and "at least 12" in weak.output
    assert mismatch.exit_code != 0 and "do not match" in mismatch.output
    assert db.session.scalar(select(User)) is None


def test_requires_seeded_roles(app, prompts):
    result = _invoke(app, "--username", "jan.kowalski", "--display-name", "Jan Kowalski")

    assert result.exit_code != 0 and "seed-rbac" in result.output
