"""Audit entries. Never pass passwords, hashes, session/CSRF tokens or cookies in ``details``."""

import hashlib
import hmac
import json
import logging
from typing import Any

from flask import current_app
from sqlalchemy import event

from app.extensions import db
from app.models.workflow import AuditLog

from app.utils.clock import get_clock
from app.utils.usernames import is_valid_username

logger = logging.getLogger("fluxis.audit")
_PENDING = "pending_audit_log"


def audit_username(username: str, *, user_exists: bool) -> str:
    """Username safe for audit/logs. A login that is neither a valid username nor an existing
    account may be a password typed into the wrong field: store only a keyed fingerprint
    (stable, so repeated attempts can still be correlated)."""
    if user_exists or is_valid_username(username):
        return username
    digest = hmac.new(current_app.config["SECRET_KEY"].encode(), username.encode(), hashlib.sha256).hexdigest()
    return f"<invalid>{digest[:12]}"


def record(
    action: str,
    *,
    user_id: str | None = None,
    actor: str | None = None,
    resource_type: str | None = None,
    resource_id: str | None = None,
    details: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> AuditLog:
    """Add an audit entry to the current transaction (the caller commits). It is logged after the commit."""
    entry = AuditLog(
        action=action,
        user_id=user_id,
        actor=actor,
        resource_type=resource_type,
        resource_id=resource_id,
        details=json.dumps(details, ensure_ascii=False, sort_keys=True) if details else None,
        ip_address=ip_address,
        created_at=get_clock()(),
    )
    db.session.add(entry)
    db.session().info.setdefault(_PENDING, []).append((action, user_id, actor, ip_address, entry.details or "{}"))
    return entry


@event.listens_for(db.session, "after_commit")
def _log_committed(session) -> None:
    """Log only what was really saved."""
    for values in session.info.pop(_PENDING, ()):
        logger.info("%s user_id=%s actor=%s ip=%s details=%s", *values)


@event.listens_for(db.session, "after_rollback")
def _forget_rolled_back(session) -> None:
    session.info.pop(_PENDING, None)
