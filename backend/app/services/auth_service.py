"""Authentication use cases: login, logout, current user, password change. No HTTP code here."""

from datetime import datetime

from sqlalchemy import select

from app.errors import (
    AccountInactiveError,
    AccountLockedError,
    AccountTemporarilyLockedError,
    InvalidCredentialsError,
    PermissionDeniedError,
    TooManyRequestsError,
    ValidationFailedError,
)
from app.extensions import db
from app.models.auth import UserSession
from app.models.user import User
from app.services import audit_service, lockout_service, password_service, session_service, throttle_service
from app.services.auth_providers import get_provider
from app.services.authorization_service import get_permission_keys, get_role_names
from app.utils.clock import get_clock
from app.utils.usernames import login_key


def _reject_login(
    username: str,
    ip_address: str,
    now: datetime,
    reason: str,
    user: User | None = None,
    *,
    record: bool = True,
) -> None:
    safe_username = audit_service.audit_username(username, user_exists=user is not None)
    if record:
        throttle_service.record_attempt(safe_username, ip_address, False, now)
    audit_service.record(
        "auth.login.failure",
        user_id=user.id if user else None,
        details={"username": safe_username, "reason": reason},
        ip_address=ip_address,
    )
    db.session.commit()


def _raise_lock(state: lockout_service.LockState) -> None:
    if state.permanent:
        raise AccountLockedError()
    raise AccountTemporarilyLockedError(state.retry_after_seconds)


def _lock_reason(state: lockout_service.LockState) -> str:
    return "account_locked" if state.permanent else "account_temporarily_locked"


def login(
    username: str,
    password: str,
    ip_address: str | None,
    user_agent: str | None,
    previous_session: UserSession | None = None,
) -> tuple[str, UserSession]:
    """Returns ``(raw_token, session)``. Follows AUTH_BACKEND_PLAN §4 "Login decision order"
    (step 1, body validation, happens in the schema). ``previous_session`` (a valid session of
    the same browser) is revoked on success."""
    username = login_key(username)
    ip_address = ip_address or throttle_service.UNKNOWN_IP
    now = get_clock()()

    # 2. Per-IP throttle: no password verification. Not recorded as an attempt, otherwise a
    #    client that honours Retry-After would keep itself throttled (it is still audited).
    retry_after = throttle_service.retry_after_seconds(ip_address, now)
    if retry_after is not None:
        _reject_login(username, ip_address, now, "too_many_requests", record=False)
        raise TooManyRequestsError(retry_after)

    # 3. Lockout: reserve the attempt before verifying (same 423 for any password and for
    #    unknown usernames; attempts during a lock are not counted).
    lock = lockout_service.reserve_attempt(username, now)
    db.session.commit()
    if lock is not None:
        _reject_login(username, ip_address, now, _lock_reason(lock))
        _raise_lock(lock)

    # 4. Look up the user and verify the password (dummy hash for unknown users / no password).
    user = db.session.scalar(select(User).where(User.username == username))
    if not get_provider(user).authenticate(user, password):
        # 5. Same 401 for a wrong password and an unknown user, also when this failure locks.
        lockout_service.register_failure(username, now, ip_address)
        _reject_login(username, ip_address, now, "invalid_credentials", user)
        raise InvalidCredentialsError()

    # 6. Correct password but inactive account: not counted as a lockout failure.
    if not user.is_active:
        lockout_service.release_attempt(username, now)
        _reject_login(username, ip_address, now, "account_inactive", user)
        raise AccountInactiveError()

    # 7. Success, unless a parallel request locked the account after step 3.
    if not lockout_service.complete_success(username, now):
        lock = lockout_service.get_state(username, now)
        _reject_login(username, ip_address, now, _lock_reason(lock), user)
        _raise_lock(lock)
    throttle_service.record_attempt(username, ip_address, True, now)
    if user.auth_source == "local" and password_service.needs_rehash(user.password_hash):
        user.password_hash = password_service.hash_password(password)
    user.last_login_at = now
    if previous_session is not None:
        session_service.revoke_session(previous_session)
    raw_token, session = session_service.create_session(user, ip_address, user_agent)
    audit_service.record(
        "auth.login.success",
        user_id=user.id,
        resource_type="user_session",
        resource_id=session.id,
        details={"username": username},
        ip_address=ip_address,
    )
    db.session.commit()
    return raw_token, session


def logout(session: UserSession, ip_address: str | None) -> None:
    session_service.revoke_session(session)
    audit_service.record(
        "auth.logout",
        user_id=session.user_id,
        resource_type="user_session",
        resource_id=session.id,
        ip_address=ip_address,
    )
    db.session.commit()


def change_password(
    session: UserSession, current_password: str, new_password: str, ip_address: str | None, user_agent: str | None
) -> tuple[str, UserSession]:
    """Wrong current password: 422 on ``currentPassword`` and counted in the lockout (a stolen
    session must not allow unlimited guessing). Success revokes *all* sessions of the user and
    returns a new one for this browser ``(raw_token, session)``."""
    user = session.user
    now = get_clock()()
    if user.auth_source != "local":
        raise PermissionDeniedError("The password of a directory account cannot be changed here.")

    lock = lockout_service.reserve_attempt(user.username, now)
    db.session.commit()
    if lock is not None:
        _raise_lock(lock)

    if not get_provider(user).authenticate(user, current_password):
        lockout_service.register_failure(user.username, now, ip_address)
        audit_service.record(
            "auth.password.change_failed",
            user_id=user.id,
            details={"username": user.username, "reason": "invalid_current_password"},
            ip_address=ip_address,
        )
        db.session.commit()
        raise ValidationFailedError("currentPassword", "Current password is incorrect.")

    try:
        password_service.validate_new_password(new_password, username=user.username, current_hash=user.password_hash)
    except ValidationFailedError:
        # The current password was right: the attempt does not count.
        lockout_service.release_attempt(user.username, now)
        db.session.commit()
        raise
    if not lockout_service.complete_success(user.username, now):
        db.session.commit()
        _raise_lock(lockout_service.get_state(user.username, now))

    user.password_hash = password_service.hash_password(new_password)
    user.password_changed_at = now
    revoked = session_service.revoke_all_for_user(user.id)
    raw_token, new_session = session_service.create_session(user, ip_address, user_agent)
    audit_service.record("auth.password.changed", user_id=user.id, details={"username": user.username}, ip_address=ip_address)
    audit_service.record(
        "auth.session.revoked",
        user_id=user.id,
        details={"reason": "password_changed", "count": revoked},
        ip_address=ip_address,
    )
    db.session.commit()
    return raw_token, new_session


def get_current_user_context(session: UserSession) -> dict:
    """User, role codes, permission keys, CSRF token and session expiry (camelCase body)."""
    user = session.user
    return {
        "user": {
            "id": user.id,
            "username": user.username,
            "display_name": user.display_name,
            "email": user.email,
            "roles": get_role_names(user),
        },
        "permissions": get_permission_keys(user),
        "csrf_token": session.csrf_token,
        "session_expires_at": session.idle_expires_at,
    }
