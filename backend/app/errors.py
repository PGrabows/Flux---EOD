"""Common API error format and the central error handlers.

Every error response has the shape::

    {"error": {"code": "...", "message": "...", "details": null}}

``details`` is used only by ``validation_error`` (a list of ``{field, message}``).
"""

import re
from collections.abc import Mapping
from typing import Any

from flask import Flask, jsonify
from pydantic import ValidationError
from sqlalchemy.orm.exc import StaleDataError
from werkzeug.exceptions import HTTPException


class AppError(Exception):
    """Base class for domain errors that map to an HTTP response.

    Subclasses set ``status_code``, ``code`` and a default ``message``; services raise
    them and the central handler turns them into the common format.
    """

    status_code = 500
    code = "internal_error"
    message = "Internal server error."

    def __init__(
        self,
        message: str | None = None,
        *,
        details: Any = None,
        headers: Mapping[str, str] | None = None,
    ):
        super().__init__(message or self.message)
        self.message = message or self.message
        self.details = details
        self.headers = dict(headers or {})


class NotFoundError(AppError):
    status_code = 404
    code = "not_found"
    message = "Resource not found."


class ValidationFailedError(AppError):
    """422 with ``details`` = list of ``{field, message}`` (same shape as Pydantic errors)."""

    status_code = 422
    code = "validation_error"
    message = "Request validation failed."

    def __init__(self, field: str, message: str):
        super().__init__(details=[{"field": field, "message": message}])


class InvalidStateError(AppError):
    status_code = 409
    code = "invalid_state"
    message = "This action is not possible in the current state."


class AlreadyExistsError(AppError):
    status_code = 409
    code = "already_exists"
    message = "This item already exists."


class StaleVersionError(AppError):
    status_code = 409
    code = "stale_version"
    message = "Someone else has changed this in the meantime. Reload and try again."


class InsufficientStorageError(AppError):
    status_code = 507
    code = "insufficient_storage"
    message = "There is not enough disk space to store the file. Contact an administrator."


class UploadLimitError(AppError):
    status_code = 429
    code = "upload_limit_reached"
    message = "You have reached the daily upload limit. Try again later."


class PermissionDeniedError(AppError):
    status_code = 403
    code = "permission_denied"
    message = "You do not have permission to perform this action."


class NotAuthenticatedError(AppError):
    status_code = 401
    code = "not_authenticated"
    message = "Authentication required."


class SessionExpiredError(AppError):
    status_code = 401
    code = "session_expired"
    message = "Your session has expired. Please log in again."


class InvalidCredentialsError(AppError):
    status_code = 401
    code = "invalid_credentials"
    message = "Invalid username or password."


class AccountInactiveError(AppError):
    status_code = 403
    code = "account_inactive"
    message = "This account is inactive."


class CsrfFailedError(AppError):
    status_code = 403
    code = "csrf_failed"
    message = "CSRF validation failed."


class _RetryAfterError(AppError):
    def __init__(self, retry_after_seconds: int):
        super().__init__(headers={"Retry-After": str(max(1, int(retry_after_seconds)))})


class AccountTemporarilyLockedError(_RetryAfterError):
    status_code = 423
    code = "account_temporarily_locked"
    message = "Too many failed login attempts. Try again later."


class AccountLockedError(AppError):
    status_code = 423
    code = "account_locked"
    message = "This account is locked. Contact an administrator."


class TooManyRequestsError(_RetryAfterError):
    status_code = 429
    code = "too_many_requests"
    message = "Too many login attempts. Try again later."


def error_response(status_code: int, code: str, message: str, details: Any = None, headers=None):
    response = jsonify({"error": {"code": code, "message": message, "details": details}})
    response.status_code = status_code
    for name, value in (headers or {}).items():
        response.headers[name] = value
    return response


def _snake_case(name: str) -> str:
    return re.sub(r"(?<!^)(?=[A-Z])", "_", name).lower()


def _validation_details(exc: ValidationError) -> list[dict[str, str]]:
    # Never echo the rejected input back (it may be a password).
    return [
        {"field": ".".join(str(part) for part in error["loc"]), "message": error["msg"]}
        for error in exc.errors(include_input=False, include_url=False)
    ]


def register_error_handlers(app: Flask) -> None:
    @app.errorhandler(AppError)
    def handle_app_error(exc: AppError):
        return error_response(exc.status_code, exc.code, exc.message, exc.details, exc.headers)

    @app.errorhandler(ValidationError)
    def handle_validation_error(exc: ValidationError):
        return error_response(422, "validation_error", "Request validation failed.", _validation_details(exc))

    @app.errorhandler(StaleDataError)
    def handle_stale_data(exc: StaleDataError):
        return handle_app_error(StaleVersionError())

    @app.errorhandler(HTTPException)
    def handle_http_exception(exc: HTTPException):
        status_code = exc.code or 500
        # Keep protocol headers such as Allow (405) or Retry-After; drop Content-Type.
        headers = {name: value for name, value in exc.get_headers() if name.lower() != "content-type"}
        return error_response(status_code, _snake_case(type(exc).__name__), exc.description or exc.name, None, headers)

    @app.errorhandler(Exception)
    def handle_unexpected_error(exc: Exception):
        app.logger.exception("Unhandled exception")
        return error_response(500, "internal_error", "Internal server error.")
