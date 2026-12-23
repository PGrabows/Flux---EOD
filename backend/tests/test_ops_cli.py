import json
import sqlite3
from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.extensions import db
from app.models.auth import LoginAttempt, LoginLockout, UserSession
from app.models.user import User
from app.models.workflow import AuditLog
from app.services import backup_service, lockout_service, session_service, throttle_service


def _run(app, *args):
    return app.test_cli_runner().invoke(args=list(args))


def _count(model):
    return db.session.scalar(select(func.count()).select_from(model))


def test_unlock_cli(app, make_user, clock):
    make_user()
    for _ in range(5):
        lockout_service.reserve_attempt("jan.kowalski", clock.now)
        lockout_service.register_failure("jan.kowalski", clock.now)
    db.session.commit()

    result = _run(app, "auth", "unlock", "--username", " Jan.Kowalski ")

    assert result.exit_code == 0 and "Unlocked jan.kowalski" in result.output
    assert not lockout_service.get_state("jan.kowalski", clock.now).is_locked
    entry = db.session.scalar(select(AuditLog).where(AuditLog.action == "auth.account.unlocked"))
    assert entry.actor == "cli" and entry.user_id is None
    assert json.loads(entry.details) == {"hadLockout": True, "username": "jan.kowalski"}
    assert "no lockout state" in _run(app, "auth", "unlock", "--username", "jan.kowalski").output


def test_purge_sessions_cli(app, make_user, clock):
    user = make_user()
    active_token, _ = session_service.create_session(user, None, None)
    _, revoked = session_service.create_session(user, None, None)
    session_service.revoke_session(revoked)
    expired_token, _ = session_service.create_session(user, None, None)
    db.session.commit()
    db.session.execute(
        UserSession.__table__.update()
        .where(UserSession.token_hash == session_service.hash_token(expired_token))
        .values(idle_expires_at=clock.now - timedelta(seconds=1))
    )
    throttle_service.record_attempt("old.attempt", "203.0.113.1", False, clock.now - timedelta(days=31))
    throttle_service.record_attempt("new.attempt", "203.0.113.1", False, clock.now - timedelta(days=29))
    db.session.add_all(
        [
            LoginLockout(username_normalized="stale.row", failed_count=2, updated_at=clock.now - timedelta(days=31)),
            LoginLockout(username_normalized="fresh.row", failed_count=2, updated_at=clock.now),
            LoginLockout(
                username_normalized="perm.locked",
                stage=1,
                permanently_locked_at=clock.now - timedelta(days=90),
                updated_at=clock.now - timedelta(days=90),
            ),
        ]
    )
    db.session.commit()

    result = _run(app, "auth", "purge-sessions")

    assert result.exit_code == 0, result.output
    assert "Purged 2 sessions, 1 login attempts, 1 lockout rows." in result.output
    assert session_service.resolve_session(active_token) is not None
    assert _count(UserSession) == 1 and _count(LoginAttempt) == 1
    assert {row.username_normalized for row in db.session.scalars(select(LoginLockout))} == {"fresh.row", "perm.locked"}


def test_backup_db_cli_and_retention(app, make_user, clock, tmp_path):
    make_user()
    out = tmp_path / "backups"

    for _ in range(16):
        result = _run(app, "ops", "backup-db", "--out", str(out))
        assert result.exit_code == 0, result.output
        clock.advance(days=1)

    backups = sorted(out.glob("fluxis-*.db"))
    assert len(backups) == 14
    assert backups[0].name == "fluxis-20261219T120000Z.db"
    assert oct(backups[-1].stat().st_mode & 0o777) == "0o600"
    assert not list(out.glob("*.partial"))
    with sqlite3.connect(backups[-1]) as conn:
        assert conn.execute("SELECT username FROM users").fetchall() == [("jan.kowalski",)]
        assert conn.execute("PRAGMA journal_mode").fetchone()[0] == "delete"
    assert _count(User) == 1


def test_backup_db_refuses_existing_target(app, clock, tmp_path):
    assert _run(app, "ops", "backup-db", "--out", str(tmp_path)).exit_code == 0

    result = _run(app, "ops", "backup-db", "--out", str(tmp_path))

    assert result.exit_code != 0 and "already exists" in result.output


@pytest.mark.parametrize(
    "uri, message",
    [
        ("postgresql+psycopg://user:secret@db/fluxis", "supports only SQLite"),
        ("sqlite://", "file-based"),
        ("sqlite:///:memory:", "file-based"),
        ("sqlite:////nonexistent/dir/fluxis.db", "not found"),
    ],
)
def test_backup_requires_existing_sqlite_file(uri, message):
    with pytest.raises(backup_service.BackupError, match=message) as excinfo:
        backup_service.sqlite_database_path(uri)

    assert "secret" not in str(excinfo.value)
