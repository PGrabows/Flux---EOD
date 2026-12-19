"""Per-IP login throttling backed by ``login_attempts`` (complements the nginx limit_req)."""

import math
from datetime import datetime, timedelta

from flask import current_app
from sqlalchemy import select

from app.extensions import db
from app.models.auth import LoginAttempt

UNKNOWN_IP = "unknown"


def retry_after_seconds(ip_address: str, now: datetime) -> int | None:
    """Seconds until the IP may try again, or None if it is not throttled.

    Throttled when the IP has at least LOGIN_MAX_FAILURES_PER_IP failed attempts in the last
    LOGIN_IP_WINDOW_MINUTES. It may retry once the N-th most recent failure leaves the window
    (seconds rounded up).
    """
    max_failures = current_app.config["LOGIN_MAX_FAILURES_PER_IP"]
    window = timedelta(minutes=current_app.config["LOGIN_IP_WINDOW_MINUTES"])
    nth_most_recent = db.session.scalar(
        select(LoginAttempt.created_at)
        .where(
            LoginAttempt.ip_address == ip_address,
            LoginAttempt.succeeded.is_(False),
            LoginAttempt.created_at > now - window,
        )
        .order_by(LoginAttempt.created_at.desc())
        .offset(max_failures - 1)
        .limit(1)
    )
    if nth_most_recent is None:
        return None
    return max(1, math.ceil((nth_most_recent + window - now).total_seconds()))


def record_attempt(username: str, ip_address: str, succeeded: bool, now: datetime) -> None:
    """Record a login attempt. The caller commits.

    Every attempt is recorded except those rejected by this throttle (429): counting them would
    keep a client that honours Retry-After throttled forever (they are still audited).
    ``username`` must already be safe to store (see audit_service.audit_username)."""
    db.session.add(
        LoginAttempt(username_normalized=username, ip_address=ip_address, succeeded=succeeded, created_at=now)
    )
