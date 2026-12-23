from uuid import uuid4

from app.extensions import db
from app.models.types import UtcDateTime
from app.utils.clock import utcnow


class UserSession(db.Model):
    """Server-side session; the browser holds only the raw token (cookie), we store its SHA-256."""

    __tablename__ = "user_sessions"

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid4()))
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = db.Column(db.String(64), unique=True, nullable=False)
    csrf_token = db.Column(db.String(64), nullable=False)
    created_at = db.Column(UtcDateTime, nullable=False, default=utcnow)
    last_seen_at = db.Column(UtcDateTime, nullable=False, default=utcnow)
    idle_expires_at = db.Column(UtcDateTime, nullable=False, index=True)
    revoked_at = db.Column(UtcDateTime, nullable=True)
    ip_address = db.Column(db.String(45), nullable=True)
    user_agent = db.Column(db.String(255), nullable=True)

    user = db.relationship("User")


class LoginAttempt(db.Model):
    __tablename__ = "login_attempts"
    # Per-IP window query: WHERE ip_address = ? AND created_at >= ?
    __table_args__ = (db.Index("ix_login_attempts_ip_address_created_at", "ip_address", "created_at"),)

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid4()))
    # May not match an existing user; truncated to 64 characters.
    username_normalized = db.Column(db.String(64), nullable=False, index=True)
    ip_address = db.Column(db.String(45), nullable=False)
    succeeded = db.Column(db.Boolean, nullable=False)
    created_at = db.Column(UtcDateTime, nullable=False, default=utcnow, index=True)


class LoginLockout(db.Model):
    """Lockout state per normalized username, whether or not such a user exists."""

    __tablename__ = "login_lockouts"

    username_normalized = db.Column(db.String(64), primary_key=True)
    # Failures in the current stage.
    failed_count = db.Column(db.Integer, nullable=False, default=0, server_default="0")
    # 0 = no lock yet, 1 = temporary lock already applied once.
    stage = db.Column(db.Integer, nullable=False, default=0, server_default="0")
    locked_until = db.Column(UtcDateTime, nullable=True)
    # Set = permanent lock, cleared only by an admin.
    permanently_locked_at = db.Column(UtcDateTime, nullable=True)
    updated_at = db.Column(UtcDateTime, nullable=False, default=utcnow, onupdate=utcnow)
