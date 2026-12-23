from uuid import uuid4

from app.extensions import db
from app.models.types import UtcDateTime
from app.utils.clock import utcnow


class Department(db.Model):
    __tablename__ = "departments"

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid4()))
    name = db.Column(db.String(100), nullable=False)
    # Lower-cased name: SQLite's own case folding ignores Polish letters.
    name_key = db.Column(db.String(100), unique=True, nullable=False)
    created_at = db.Column(UtcDateTime, nullable=False, default=utcnow)


class User(db.Model):
    __tablename__ = "users"
    __table_args__ = (db.CheckConstraint("auth_source IN ('local', 'ldap')", name="auth_source"),)

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid4()))
    # Normalized (strip + lower) "firstname.lastname"; the login identifier.
    username = db.Column(db.String(64), unique=True, index=True, nullable=False)
    display_name = db.Column(db.String(255), nullable=False)
    # Informational only, never used for login.
    email = db.Column(db.String(255), unique=True, nullable=True)
    # NULL for directory (LDAP) users.
    password_hash = db.Column(db.String(255), nullable=True)
    auth_source = db.Column(db.String(16), nullable=False, default="local", server_default="local")
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    department_id = db.Column(db.String(36), db.ForeignKey("departments.id"), nullable=True, index=True)
    last_login_at = db.Column(UtcDateTime, nullable=True)
    password_changed_at = db.Column(UtcDateTime, nullable=True)
    created_at = db.Column(UtcDateTime, nullable=False, default=utcnow)
    updated_at = db.Column(UtcDateTime, nullable=False, default=utcnow, onupdate=utcnow)

    department = db.relationship("Department")
    roles = db.relationship("UserRole", back_populates="user", cascade="all, delete-orphan", passive_deletes=True)


class Role(db.Model):
    __tablename__ = "roles"

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid4()))
    name = db.Column(db.String(100), unique=True, nullable=False)
    description = db.Column(db.String(255))
    created_at = db.Column(UtcDateTime, default=utcnow)

    users = db.relationship("UserRole", back_populates="role", cascade="all, delete-orphan", passive_deletes=True)
    permissions = db.relationship(
        "RolePermission", back_populates="role", cascade="all, delete-orphan", passive_deletes=True
    )


class Permission(db.Model):
    __tablename__ = "permissions"

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid4()))
    name = db.Column(db.String(100), unique=True, nullable=False)
    description = db.Column(db.String(255))


class UserRole(db.Model):
    __tablename__ = "user_roles"
    # The unique index on (user_id, role_id) also serves lookups by user_id.
    __table_args__ = (db.UniqueConstraint("user_id", "role_id"),)

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid4()))
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    role_id = db.Column(db.String(36), db.ForeignKey("roles.id", ondelete="CASCADE"), nullable=False, index=True)

    user = db.relationship("User", back_populates="roles")
    role = db.relationship("Role", back_populates="users")


class RolePermission(db.Model):
    __tablename__ = "role_permissions"
    # The unique index on (role_id, permission_id) also serves lookups by role_id.
    __table_args__ = (db.UniqueConstraint("role_id", "permission_id"),)

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid4()))
    role_id = db.Column(db.String(36), db.ForeignKey("roles.id", ondelete="CASCADE"), nullable=False)
    permission_id = db.Column(
        db.String(36), db.ForeignKey("permissions.id", ondelete="CASCADE"), nullable=False, index=True
    )

    role = db.relationship("Role", back_populates="permissions")
    permission = db.relationship("Permission")
