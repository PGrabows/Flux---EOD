from datetime import timedelta, timezone

import pytest
import sqlalchemy as sa

from app.extensions import db
from app.models.auth import LoginLockout, UserSession
from app.models.user import Permission, Role, RolePermission, User, UserRole
from app.utils.clock import utcnow


def _user(username="jan.kowalski"):
    return User(username=username, display_name="Jan Kowalski", password_hash="x")


def _session(user):
    now = utcnow()
    return UserSession(user=user, token_hash="a" * 64, csrf_token="c" * 64, idle_expires_at=now + timedelta(minutes=30))


def test_user_defaults_and_aware_timestamps(app):
    user = User(username="ldap.user", display_name="LDAP User", auth_source="ldap")
    db.session.add(user)
    db.session.commit()
    db.session.expire_all()

    stored = db.session.get(User, user.id)
    assert stored.is_active is True
    assert stored.email is None and stored.password_hash is None
    assert stored.created_at.tzinfo is timezone.utc
    assert stored.created_at <= utcnow()


def test_auth_source_is_constrained(app):
    db.session.add(User(username="jan.kowalski", display_name="Jan", auth_source="saml"))

    with pytest.raises(sa.exc.IntegrityError):
        db.session.commit()


def test_username_is_unique(app):
    db.session.add_all([_user(), _user()])

    with pytest.raises(sa.exc.IntegrityError):
        db.session.commit()


def test_user_role_pair_is_unique(app):
    user, role = _user(), Role(name="SysAdmin")
    db.session.add_all([UserRole(user=user, role=role), UserRole(user=user, role=role)])

    with pytest.raises(sa.exc.IntegrityError):
        db.session.commit()


def test_deleting_user_cascades_to_roles_and_sessions(app):
    user, role = _user(), Role(name="SysAdmin")
    db.session.add_all([UserRole(user=user, role=role), _session(user)])
    db.session.commit()

    db.session.execute(sa.delete(User).where(User.id == user.id))
    db.session.commit()

    assert db.session.scalar(sa.select(sa.func.count()).select_from(UserRole)) == 0
    assert db.session.scalar(sa.select(sa.func.count()).select_from(UserSession)) == 0


def test_deleting_role_cascades_to_role_permissions(app):
    role = Role(name="Viewer")
    db.session.add(RolePermission(role=role, permission=Permission(name="documents:view")))
    db.session.commit()

    db.session.execute(sa.delete(Role).where(Role.id == role.id))
    db.session.commit()

    assert db.session.scalar(sa.select(sa.func.count()).select_from(RolePermission)) == 0


def test_session_token_hash_is_unique(app):
    user = _user()
    db.session.add_all([_session(user), _session(user)])

    with pytest.raises(sa.exc.IntegrityError):
        db.session.commit()


def test_lockout_row_for_unknown_username(app):
    db.session.add(LoginLockout(username_normalized="nie.istnieje"))
    db.session.commit()

    lockout = db.session.get(LoginLockout, "nie.istnieje")
    assert (lockout.failed_count, lockout.stage, lockout.locked_until) == (0, 0, None)
