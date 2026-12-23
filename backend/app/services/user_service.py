"""User administration use cases (SysAdmin per RBAC matrix). Used by /api/users and the CLI.

``actor`` is the acting user (permissions are checked); the CLI passes ``actor=None`` with
``system_actor="cli"`` (trusted local operator, recorded as the audit actor).
"""

from collections import defaultdict
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import joinedload

from app.errors import InvalidStateError, NotFoundError, PermissionDeniedError, ValidationFailedError
from app.extensions import db
from app.models.auth import LoginLockout
from app.models.user import Role, User, UserRole
from app.schemas.user import AssignRoleRequest, CreateUserRequest, ListUsersQuery, UpdateUserRequest, UserResponse
from app.services import audit_service, department_service, lockout_service, password_service, session_service
from app.services.authorization_service import get_role_names, require_permission
from app.utils.clock import get_clock
from app.utils.usernames import is_valid_username, login_key, transliterate_username

SYSTEM_ACTORS = {"cli"}


def _authorize(actor: User | None, key: str, system_actor: str | None) -> None:
    if actor is not None:
        require_permission(actor, key)
    elif system_actor not in SYSTEM_ACTORS:
        raise PermissionDeniedError()


def _actor_fields(actor: User | None, system_actor: str | None) -> dict:
    return {"user_id": actor.id} if actor is not None else {"actor": system_actor}


def _roles_by_user(user_ids: list[str]) -> dict[str, list[str]]:
    roles: dict[str, list[str]] = defaultdict(list)
    if user_ids:
        rows = db.session.execute(
            select(UserRole.user_id, Role.name)
            .join(Role, Role.id == UserRole.role_id)
            .where(UserRole.user_id.in_(user_ids))
            .order_by(Role.name)
        )
        for user_id, role_name in rows:
            roles[user_id].append(role_name)
    return roles


def _serialize(user: User, lockout: LoginLockout | None, roles: list[str]) -> dict:
    lock = lockout_service.state_from_row(lockout, get_clock()())
    return UserResponse(
        id=user.id,
        username=user.username,
        display_name=user.display_name,
        email=user.email,
        auth_source=user.auth_source,
        is_active=user.is_active,
        department=user.department,
        roles=roles,
        last_login_at=user.last_login_at,
        is_locked=lock.is_locked,
        locked_at=lock.locked_at,
        locked_until=lock.locked_until,
    ).model_dump(mode="json", by_alias=True)


def serialize_user(user: User) -> dict:
    lockout = db.session.get(LoginLockout, user.username, populate_existing=True)
    return _serialize(user, lockout, _roles_by_user([user.id])[user.id])


def _get_user_or_404(user_id: str) -> User:
    user = db.session.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found.")
    return user


def _find_roles(codes: list[str], field: str) -> list[Role]:
    codes = list(dict.fromkeys(codes))
    roles = list(db.session.scalars(select(Role).where(Role.name.in_(codes)))) if codes else []
    missing = sorted(set(codes) - {role.name for role in roles})
    if missing:
        raise ValidationFailedError(field, f"Unknown role(s): {', '.join(missing)}.")
    return roles


def _ensure_email_free(email: str | None, *, except_user_id: str | None = None) -> None:
    if email is None:
        return
    query = select(User.id).where(User.email == email)
    if except_user_id is not None:
        query = query.where(User.id != except_user_id)
    if db.session.scalar(query) is not None:
        raise ValidationFailedError("email", "This e-mail is already used by another account.")


# --- Queries -------------------------------------------------------------------------------------


def list_users(actor: User, query_args: Any) -> dict:
    require_permission(actor, "users:view")
    query = ListUsersQuery.model_validate(dict(query_args))
    total = db.session.scalar(select(func.count()).select_from(User))
    rows = db.session.execute(
        select(User, LoginLockout)
        .outerjoin(LoginLockout, LoginLockout.username_normalized == User.username)
        .options(joinedload(User.department))
        .order_by(User.username)
        .limit(query.limit)
        .offset(query.offset)
    ).all()
    roles = _roles_by_user([user.id for user, _ in rows])  # one query for all roles (no N+1)
    return {
        "items": [_serialize(user, lockout, roles[user.id]) for user, lockout in rows],
        "total": total,
        "limit": query.limit,
        "offset": query.offset,
    }


def get_user(actor: User, user_id: str) -> dict:
    require_permission(actor, "users:view")
    return serialize_user(_get_user_or_404(user_id))


# --- Commands ------------------------------------------------------------------------------------


def check_new_user(username: str, email: str | None = None, roles: list[str] | None = None) -> str:
    """Validate what does not need the password; returns the normalized username.
    (The CLI calls it before asking for the password.)"""
    normalized = transliterate_username(username)
    if not is_valid_username(normalized):
        raise ValidationFailedError(
            "username", 'Username must look like "firstname.lastname" (letters, optional digit suffix).'
        )
    if db.session.scalar(select(User.id).where(User.username == normalized)) is not None:
        raise ValidationFailedError("username", f"User {normalized} already exists.")
    _ensure_email_free(email.strip().lower() if email else None)
    _find_roles(roles or [], "roles")
    return normalized


def create_local_user(
    data: Any,
    *,
    actor: User | None,
    system_actor: str | None = None,
    ip_address: str | None = None,
    audit_action: str = "user.created",
) -> User:
    """Create a local (password) account with optional roles. ``data`` is the raw body."""
    _authorize(actor, "users:create", system_actor)
    request = CreateUserRequest.model_validate(data)
    if request.roles and actor is not None:
        require_permission(actor, "roles:assign")
    username = check_new_user(request.username, request.email, request.roles)
    roles = _find_roles(request.roles, "roles")
    password_service.validate_new_password(request.password, username=username, field="password")
    if request.department_id is not None:
        department_service.find_department(request.department_id)

    now = get_clock()()
    user = User(
        username=username,
        display_name=request.display_name,
        email=request.email,
        department_id=request.department_id,
        password_hash=password_service.hash_password(request.password),
        auth_source="local",
        password_changed_at=now,
    )
    db.session.add(user)
    db.session.flush()
    for role in roles:
        db.session.add(UserRole(user_id=user.id, role_id=role.id))
    audit_service.record(
        audit_action,
        **_actor_fields(actor, system_actor),
        resource_type="user",
        resource_id=user.id,
        details={"username": username, "roles": sorted(role.name for role in roles)},
        ip_address=ip_address,
    )
    db.session.commit()
    return user


def update_user(actor: User, user_id: str, data: Any, ip_address: str | None = None) -> User:
    """Change display name, e-mail, department or active flag (deactivation needs users:delete and revokes
    the user's sessions). The username cannot be changed here."""
    require_permission(actor, "users:edit")
    request = UpdateUserRequest.model_validate(data)
    changes = request.model_dump(exclude_unset=True)
    if not changes:
        raise ValidationFailedError("body", "Nothing to update.")
    user = _get_user_or_404(user_id)
    if changes.get("display_name", "") is None:
        raise ValidationFailedError("displayName", "Display name cannot be empty.")
    if "is_active" in changes and changes["is_active"] != user.is_active:
        require_permission(actor, "users:delete")  # "Delete / deactivate users"
        if user.is_active and "SysAdmin" in get_role_names(user) and not _other_active_admin_exists(user.id):
            raise InvalidStateError("The last active SysAdmin cannot be deactivated.")
    if "email" in changes:
        _ensure_email_free(changes["email"], except_user_id=user.id)
    if changes.get("department_id") is not None:
        department_service.find_department(changes["department_id"])

    changed = sorted(field for field, value in changes.items() if getattr(user, field) != value)
    for field, value in changes.items():
        setattr(user, field, value)
    if changed:
        audit_service.record(
            "user.updated",
            user_id=actor.id,
            resource_type="user",
            resource_id=user.id,
            details={"username": user.username, "fields": changed},
            ip_address=ip_address,
        )
    if "is_active" in changed and not user.is_active:
        revoked = session_service.revoke_all_for_user(user.id)
        audit_service.record(
            "auth.session.revoked",
            user_id=actor.id,
            resource_type="user",
            resource_id=user.id,
            details={"reason": "deactivated", "count": revoked},
            ip_address=ip_address,
        )
    db.session.commit()
    return user


def assign_role(
    data: Any,
    *,
    actor: User | None,
    user_id: str | None = None,
    username: str | None = None,
    system_actor: str | None = None,
    ip_address: str | None = None,
) -> tuple[User, bool]:
    """Give a role to a user; their sessions are revoked so the new rights apply on next login.
    Returns ``(user, changed)``."""
    _authorize(actor, "roles:assign", system_actor)
    request = AssignRoleRequest.model_validate(data)
    if user_id is not None:
        user = _get_user_or_404(user_id)
    else:
        user = db.session.scalar(select(User).where(User.username == login_key(username or "")))
        if user is None:
            raise NotFoundError("User not found.")
    (role,) = _find_roles([request.role], "role")
    exists = db.session.scalar(select(UserRole.id).where(UserRole.user_id == user.id, UserRole.role_id == role.id))
    if exists is not None:
        return user, False

    db.session.add(UserRole(user_id=user.id, role_id=role.id))
    revoked = session_service.revoke_all_for_user(user.id)
    audit_fields = {**_actor_fields(actor, system_actor), "resource_type": "user", "resource_id": user.id}
    audit_service.record(
        "user.role.assigned", **audit_fields, details={"username": user.username, "role": role.name}, ip_address=ip_address
    )
    audit_service.record(
        "auth.session.revoked", **audit_fields, details={"reason": "role_changed", "count": revoked}, ip_address=ip_address
    )
    db.session.commit()
    return user, True


def remove_role(actor: User, user_id: str, role_code: str, ip_address: str | None = None) -> User:
    """Take a role away; the user's sessions are revoked so the rights end at once. The last
    active SysAdmin cannot lose that role (nobody could restore it through the API)."""
    require_permission(actor, "roles:assign")
    user = _get_user_or_404(user_id)
    link = db.session.scalar(
        select(UserRole).join(Role, Role.id == UserRole.role_id).where(UserRole.user_id == user.id, Role.name == role_code)
    )
    if link is None:
        raise NotFoundError("The user does not have this role.")
    if role_code == "SysAdmin" and user.is_active and not _other_active_admin_exists(user.id):
        raise InvalidStateError("The last active SysAdmin cannot lose this role.")
    db.session.delete(link)
    revoked = session_service.revoke_all_for_user(user.id)
    audit_fields = {"user_id": actor.id, "resource_type": "user", "resource_id": user.id, "ip_address": ip_address}
    audit_service.record("user.role.removed", **audit_fields, details={"username": user.username, "role": role_code})
    audit_service.record("auth.session.revoked", **audit_fields, details={"reason": "role_changed", "count": revoked})
    db.session.commit()
    return user


def _other_active_admin_exists(user_id: str) -> bool:
    query = (
        select(User.id)
        .join(UserRole, UserRole.user_id == User.id)
        .join(Role, Role.id == UserRole.role_id)
        .where(Role.name == "SysAdmin", User.is_active.is_(True), User.id != user_id)
        .limit(1)
    )
    return db.session.scalar(query) is not None


def unlock_account(
    *,
    actor: User | None,
    user_id: str | None = None,
    username: str | None = None,
    system_actor: str | None = None,
    ip_address: str | None = None,
) -> bool:
    """Admin unlock (D4: users:edit): removes temporary/permanent lock and counters. By id
    (API, 404 if unknown) or by username (CLI; works for usernames without an account)."""
    _authorize(actor, "users:edit", system_actor)
    if user_id is not None:
        user = _get_user_or_404(user_id)
        name = user.username
    else:
        name = login_key(username or "")
        user = db.session.scalar(select(User).where(User.username == name))
    had_lockout = lockout_service.unlock(name)
    audit_service.record(
        "auth.account.unlocked",
        **_actor_fields(actor, system_actor),
        resource_type="user",
        resource_id=user.id if user else None,
        details={"username": audit_service.audit_username(name, user_exists=user is not None), "hadLockout": had_lockout},
        ip_address=ip_address,
    )
    db.session.commit()
    return had_lockout
