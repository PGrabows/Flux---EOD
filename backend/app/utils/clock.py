from collections.abc import Callable
from datetime import datetime, timezone

from flask import current_app

Clock = Callable[[], datetime]
CLOCK_EXTENSION = "fluxis.clock"


def utcnow() -> datetime:
    """The single source of "now" (aware, UTC)."""
    return datetime.now(timezone.utc)


def get_clock() -> Clock:
    """Clock used by services; tests replace it via ``app.extensions[CLOCK_EXTENSION]``."""
    return current_app.extensions.get(CLOCK_EXTENSION, utcnow)
