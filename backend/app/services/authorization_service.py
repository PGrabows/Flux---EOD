"""Authorization checks. Called inside services (.ARCHITECTURE.md §4), never only in routes."""

from sqlalchemy import select

from app.errors import PermissionDeniedError
from app.extensions import db
from app.models.user import Permission, Role, RolePermission, User, UserRole


def get_role_names(user: User) -> list[str]:
    query = select(Role.name).join(UserRole, UserRole.role_id == Role.id).where(UserRole.user_id == user.id)
    return sorted(db.session.scalars(query))


def get_permission_keys(user: User) -> list[str]:
    """Union of the permissions of all roles of the user."""
    query = (
        select(Permission.name)
        .join(RolePermission, RolePermission.permission_id == Permission.id)
        .join(UserRole, UserRole.role_id == RolePermission.role_id)
        .where(UserRole.user_id == user.id)
        .distinct()
    )
    return sorted(db.session.scalars(query))


def has_permission(user: User | None, key: str) -> bool:
    if user is None or not user.is_active:
        return False
    query = (
        select(Permission.id)
        .join(RolePermission, RolePermission.permission_id == Permission.id)
        .join(UserRole, UserRole.role_id == RolePermission.role_id)
        .where(UserRole.user_id == user.id, Permission.name == key)
        .limit(1)
    )
    return db.session.scalar(query) is not None


def require_permission(user: User | None, key: str) -> None:
    if not has_permission(user, key):
        raise PermissionDeniedError()
