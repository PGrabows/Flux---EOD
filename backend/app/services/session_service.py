"""Server-side sessions. The cookie holds a random token; only its SHA-256 is stored."""

import hashlib
import secrets
from datetime import datetime, timedelta

from flask import current_app
from sqlalchemy import delete, or_, select, update

from app.extensions import db
from app.models.auth import LoginAttempt, LoginLockout, UserSession
from app.models.user import User
from app.utils.clock import get_clock

MAX_TOKEN_LENGTH = 256
USER_AGENT_MAX_LENGTH = 255


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode()).hexdigest()


def _idle_timeout() -> timedelta:
    return timedelta(minutes=current_app.config["SESSION_IDLE_TIMEOUT_MINUTES"])


def create_session(user: User, ip_address: str | None, user_agent: str | None) -> tuple[str, UserSession]:
    """Always a new session (prevents session fixation). The caller commits."""
    now = get_clock()()
    raw_token = secrets.token_urlsafe(32)
    session = UserSession(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        csrf_token=secrets.token_urlsafe(32),
        created_at=now,
        last_seen_at=now,
        idle_expires_at=now + _idle_timeout(),
        ip_address=ip_address,
        user_agent=(user_agent or None) and user_agent[:USER_AGENT_MAX_LENGTH],
    )
    db.session.add(session)
    db.session.flush()
    return raw_token, session


def _is_permanently_locked(username: str) -> bool:
    query = select(LoginLockout.username_normalized).where(
        LoginLockout.username_normalized == username, LoginLockout.permanently_locked_at.is_not(None)
    )
    return db.session.scalar(query) is not None


def resolve_session(raw_token: str | None) -> UserSession | None:
    """Valid session for the cookie token, or None (missing, revoked, idle-expired, user inactive
    or permanently locked). Slides the idle timeout, writing at most once per touch interval."""
    if not raw_token or len(raw_token) > MAX_TOKEN_LENGTH:
        return None
    session = db.session.scalar(select(UserSession).where(UserSession.token_hash == hash_token(raw_token)))
    now = get_clock()()
    if session is None or session.revoked_at is not None or session.idle_expires_at <= now:
        return None
    user = session.user
    if not user.is_active or _is_permanently_locked(user.username):
        return None

    touch_interval = timedelta(seconds=current_app.config["SESSION_TOUCH_INTERVAL_SECONDS"])
    if now - session.last_seen_at >= touch_interval:
        session.last_seen_at = now
        session.idle_expires_at = now + _idle_timeout()
        db.session.commit()
    return session


def revoke_session(session: UserSession) -> None:
    """The caller commits."""
    if session.revoked_at is None:
        session.revoked_at = get_clock()()


def revoke_all_for_user(user_id: str, except_session_id: str | None = None) -> int:
    """Revoke all active sessions of a user (password change, deactivation, permanent lock,
    role change). The caller commits. Returns the number of revoked sessions."""
    now: datetime = get_clock()()
    statement = (
        update(UserSession)
        .where(UserSession.user_id == user_id, UserSession.revoked_at.is_(None))
        .values(revoked_at=now)
        .execution_options(synchronize_session="fetch")
    )
    if except_session_id is not None:
        statement = statement.where(UserSession.id != except_session_id)
    return db.session.execute(statement).rowcount


RETENTION = timedelta(days=30)


def purge_expired(now: datetime) -> dict[str, int]:
    """Delete expired/revoked sessions, login attempts older than 30 days and lockout rows with
    no active lock and no update for 30 days. The caller commits."""
    cutoff = now - RETENTION
    sessions = db.session.execute(
        delete(UserSession).where(or_(UserSession.revoked_at.is_not(None), UserSession.idle_expires_at <= now))
    ).rowcount
    attempts = db.session.execute(delete(LoginAttempt).where(LoginAttempt.created_at < cutoff)).rowcount
    lockouts = db.session.execute(
        delete(LoginLockout).where(
            LoginLockout.permanently_locked_at.is_(None),
            or_(LoginLockout.locked_until.is_(None), LoginLockout.locked_until <= now),
            LoginLockout.updated_at < cutoff,
        )
    ).rowcount
    return {"sessions": sessions, "attempts": attempts, "lockouts": lockouts}
