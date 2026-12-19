"""HTTP authentication layer: session loading (default deny), CSRF, the session cookie.

Authorization (permissions) is checked in services, not here.
"""

import hmac
import logging
from functools import wraps

from flask import Flask, current_app, g, request

from app.errors import CsrfFailedError, NotAuthenticatedError, SessionExpiredError
from app.services import session_service

logger = logging.getLogger("fluxis.security")

AUTH_PATH_PREFIX = "/api/auth/"
COOKIE_PATH = "/api"
# Default deny: every endpoint needs a session except these.
# health: compose/deploy health checks; login: creates the session; logout: answers 401 itself
# and clears a stale cookie.
PUBLIC_BLUEPRINTS = {"health"}
PUBLIC_ENDPOINTS = {"auth.login", "auth.logout"}
CSRF_HEADER = "X-CSRF-Token"
STATE_CHANGING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
# Login has no session yet: only the Origin check applies to it.
CSRF_TOKEN_EXEMPT_ENDPOINTS = {"auth.login"}


def _cookie_options() -> dict:
    return {
        "httponly": True,
        "secure": current_app.config["AUTH_COOKIE_SECURE"],
        "samesite": "Lax",
        "path": COOKIE_PATH,
    }


def set_session_cookie(response, raw_token: str) -> None:
    """Session cookie: no Max-Age/Expires, so it ends with the browser session (D1)."""
    response.set_cookie(current_app.config["AUTH_COOKIE_NAME"], raw_token, **_cookie_options())
    g.auth_cookie_written = True


def clear_session_cookie(response) -> None:
    response.set_cookie(current_app.config["AUTH_COOKIE_NAME"], "", max_age=0, expires=0, **_cookie_options())
    g.auth_cookie_written = True


def ensure_authenticated() -> None:
    """Raise 401: ``session_expired`` if a cookie was sent but is not valid, else ``not_authenticated``."""
    if g.get("current_user") is None:
        if g.get("auth_cookie_present"):
            raise SessionExpiredError()
        raise NotAuthenticatedError()


def login_required(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        ensure_authenticated()
        return view(*args, **kwargs)

    return wrapper


def is_public_endpoint(endpoint: str | None) -> bool:
    return endpoint in PUBLIC_ENDPOINTS or (endpoint or "").split(".", 1)[0] in PUBLIC_BLUEPRINTS


def _authenticate_request() -> None:
    """Order: routing (unknown URL -> 404/405 from Flask), then session, then CSRF."""
    g.current_user = None
    g.current_session = None
    g.auth_cookie_present = False
    g.auth_cookie_written = False
    if request.routing_exception is not None or request.blueprint in PUBLIC_BLUEPRINTS:
        return
    raw_token = request.cookies.get(current_app.config["AUTH_COOKIE_NAME"])
    g.auth_cookie_present = bool(raw_token)
    session = session_service.resolve_session(raw_token)
    if session is not None:
        g.current_session = session
        g.current_user = session.user
    if not is_public_endpoint(request.endpoint):
        ensure_authenticated()
    _check_csrf()


def _check_csrf() -> None:
    """Origin (when sent) must be allowed for state-changing requests; with a session they also
    need the session's CSRF token in X-CSRF-Token."""
    if request.method not in STATE_CHANGING_METHODS:
        return
    origin = request.headers.get("Origin")
    allowed = current_app.config["ALLOWED_ORIGINS"]
    if origin is not None and origin not in allowed:
        # Most often a misconfigured ALLOWED_ORIGINS (e.g. dev value on another port). The Origin
        # header is client-controlled: logged repr()-escaped and truncated, never a token.
        logger.warning(
            "csrf_failed: Origin %r not in ALLOWED_ORIGINS %s (%s %s)",
            origin[:200], allowed, request.method, request.path,
        )
        raise CsrfFailedError()
    session = g.current_session
    if session is None or request.endpoint in CSRF_TOKEN_EXEMPT_ENDPOINTS:
        return
    sent = request.headers.get(CSRF_HEADER, "")
    if not hmac.compare_digest(sent.encode(), session.csrf_token.encode()):
        logger.warning(
            "csrf_failed: %s X-CSRF-Token (%s %s)",
            "wrong" if sent else "missing", request.method, request.path,
        )
        raise CsrfFailedError()


def _finalize_response(response):
    if request.path.startswith(AUTH_PATH_PREFIX):
        response.headers["Cache-Control"] = "no-store"
    # A stale cookie (expired/revoked session) is cleared unless the view wrote a new one.
    if g.get("auth_cookie_present") and g.get("current_session") is None and not g.get("auth_cookie_written"):
        clear_session_cookie(response)
    return response


def init_auth(app: Flask) -> None:
    app.before_request(_authenticate_request)
    app.after_request(_finalize_response)
