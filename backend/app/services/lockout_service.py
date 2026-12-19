"""Account lockout state machine, keyed by normalized username (AUTH_BACKEND_PLAN §3.5, §4).

    [OK, stage 0] --N failures--> [TEMP LOCK] --expires--> [OK, stage 1] --N failures--> [PERMANENT]
    success resets count and stage; admin unlock removes the row.

Every attempt reserves a slot before the password is checked (``reserve_attempt``), so at most
N attempts per stage are ever verified, also with parallel requests; a success only resets the
state if no lock was applied meanwhile (``complete_success``).

The row exists for any username that failed, whether or not the user exists, so lock
responses do not reveal which accounts exist. Counters are updated atomically in SQL
(several gunicorn workers); attempts made while locked are rejected earlier and not counted.
"""

import math
from dataclasses import dataclass
from datetime import datetime, timedelta

from flask import current_app
from sqlalchemy import and_, delete, or_, select, update

from app.extensions import db
from app.models.auth import LoginLockout
from app.models.user import User
from app.services import audit_service, session_service

TEMPORARY = "temporary"
PERMANENT = "permanent"


@dataclass(frozen=True)
class LockState:
    permanent: bool = False
    locked_at: datetime | None = None
    locked_until: datetime | None = None
    retry_after_seconds: int | None = None

    @property
    def is_locked(self) -> bool:
        return self.permanent or self.locked_until is not None


def state_from_row(row: LoginLockout | None, now: datetime) -> LockState:
    if row is None:
        return LockState()
    if row.permanently_locked_at is not None:
        return LockState(permanent=True, locked_at=row.permanently_locked_at)
    if row.locked_until is not None and row.locked_until > now:
        seconds = max(1, math.ceil((row.locked_until - now).total_seconds()))
        return LockState(locked_until=row.locked_until, retry_after_seconds=seconds)
    return LockState()


def get_state(username: str, now: datetime) -> LockState:
    return state_from_row(db.session.get(LoginLockout, username, populate_existing=True), now)


def _insert_ignore(values: dict):
    """INSERT ... ON CONFLICT DO NOTHING for the dialects we support."""
    dialect = db.session.get_bind().dialect.name
    if dialect == "sqlite":
        from sqlalchemy.dialects.sqlite import insert as dialect_insert
    elif dialect == "postgresql":
        from sqlalchemy.dialects.postgresql import insert as dialect_insert
    else:  # pragma: no cover - only SQLite/PostgreSQL are supported
        raise RuntimeError(f"Unsupported database dialect for lockout: {dialect}")
    return dialect_insert(LoginLockout).values(**values).on_conflict_do_nothing()


def _not_locked(now: datetime):
    table = LoginLockout.__table__
    return and_(
        table.c.permanently_locked_at.is_(None),
        or_(table.c.locked_until.is_(None), table.c.locked_until <= now),
    )


def reserve_attempt(username: str, now: datetime) -> LockState | None:
    """Count the attempt *before* the password is verified (atomic). Returns None when reserved,
    or the lock state to answer with (423) when the account is locked or when the remaining
    attempts of this stage are already taken by requests in flight. The caller commits.

    A reservation is either kept (failure: ``register_failure``), turned into a reset
    (success: ``complete_success``) or given back (``release_attempt``).
    """
    max_failures = current_app.config["LOGIN_MAX_FAILURES_PER_STAGE"]
    table = LoginLockout.__table__
    db.session.execute(_insert_ignore({"username_normalized": username, "failed_count": 0, "stage": 0, "updated_at": now}))
    reserved = db.session.execute(
        update(table)
        .where(table.c.username_normalized == username, _not_locked(now), table.c.failed_count < max_failures)
        .values(failed_count=table.c.failed_count + 1, updated_at=now)
    ).rowcount
    if reserved:
        return None
    state = get_state(username, now)
    if state.is_locked:
        return state
    # All attempts of the stage are in flight; answer like a temporary lock.
    lock_seconds = current_app.config["LOGIN_TEMPORARY_LOCK_MINUTES"] * 60
    return LockState(locked_until=now + timedelta(seconds=lock_seconds), retry_after_seconds=lock_seconds)


def release_attempt(username: str, now: datetime) -> None:
    """Give a reservation back (the attempt does not count, e.g. inactive account)."""
    table = LoginLockout.__table__
    db.session.execute(
        update(table)
        .where(table.c.username_normalized == username, table.c.failed_count > 0, _not_locked(now))
        .values(failed_count=table.c.failed_count - 1, updated_at=now)
    )


def register_failure(username: str, now: datetime, ip_address: str | None = None) -> str | None:
    """Keep the reserved attempt as a failure and apply a lock when the threshold is reached.
    The caller commits. Returns TEMPORARY / PERMANENT when this failure applied a lock."""
    max_failures = current_app.config["LOGIN_MAX_FAILURES_PER_STAGE"]
    lock_minutes = current_app.config["LOGIN_TEMPORARY_LOCK_MINUTES"]
    table = LoginLockout.__table__
    # Each transition is a conditional UPDATE: only the request that crosses the threshold applies it.
    temporary = db.session.execute(
        update(table)
        .where(
            table.c.username_normalized == username,
            table.c.stage == 0,
            table.c.failed_count >= max_failures,
            _not_locked(now),
        )
        .values(stage=1, failed_count=0, locked_until=now + timedelta(minutes=lock_minutes), updated_at=now)
    ).rowcount
    permanent = 0
    if not temporary:
        permanent = db.session.execute(
            update(table)
            .where(
                table.c.username_normalized == username,
                table.c.stage == 1,
                table.c.failed_count >= max_failures,
                _not_locked(now),
            )
            .values(permanently_locked_at=now, locked_until=None, updated_at=now)
        ).rowcount

    if not (temporary or permanent):
        return None
    user_id = db.session.scalar(select(User.id).where(User.username == username))
    audit_name = audit_service.audit_username(username, user_exists=user_id is not None)
    if temporary:
        audit_service.record(
            "auth.lockout.temporary",
            user_id=user_id,
            details={"username": audit_name, "lockedMinutes": lock_minutes},
            ip_address=ip_address,
        )
        return TEMPORARY
    audit_service.record("auth.lockout.permanent", user_id=user_id, details={"username": audit_name}, ip_address=ip_address)
    if user_id is not None:
        revoked = session_service.revoke_all_for_user(user_id)
        if revoked:
            audit_service.record(
                "auth.session.revoked",
                user_id=user_id,
                details={"reason": "permanent_lockout", "count": revoked},
                ip_address=ip_address,
            )
    return PERMANENT


def complete_success(username: str, now: datetime) -> bool:
    """After a correct password: reset count and stage, but only if no lock was applied in the
    meantime by a parallel request. Returns False when the account is (now) locked. The caller commits."""
    table = LoginLockout.__table__
    updated = db.session.execute(
        update(table)
        .where(table.c.username_normalized == username, _not_locked(now))
        .values(failed_count=0, stage=0, locked_until=None, updated_at=now)
    ).rowcount
    return bool(updated) or not get_state(username, now).is_locked


def unlock(username: str) -> bool:
    """Remove any lock and counters. Returns whether there was a row. The caller commits."""
    return bool(db.session.execute(delete(LoginLockout).where(LoginLockout.username_normalized == username)).rowcount)


