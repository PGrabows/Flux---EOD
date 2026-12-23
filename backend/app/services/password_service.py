"""Argon2id password hashing and the local password policy."""

import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from flask import current_app

from app.errors import ValidationFailedError
from app.utils.usernames import username_parts

MIN_PASSWORD_LENGTH = 12
MAX_PASSWORD_LENGTH = 1024
_HASHER_EXTENSION = "fluxis.password_hasher"
_DUMMY_HASH_EXTENSION = "fluxis.dummy_password_hash"


class PasswordTooLongError(ValueError):
    pass


def _hasher() -> PasswordHasher:
    hasher = current_app.extensions.get(_HASHER_EXTENSION)
    if hasher is None:
        config = current_app.config
        hasher = PasswordHasher(
            time_cost=config["ARGON2_TIME_COST"],
            memory_cost=config["ARGON2_MEMORY_COST"],
            parallelism=config["ARGON2_PARALLELISM"],
        )
        current_app.extensions[_HASHER_EXTENSION] = hasher
    return hasher


def hash_password(plain: str) -> str:
    if len(plain) > MAX_PASSWORD_LENGTH:
        raise PasswordTooLongError(f"Password longer than {MAX_PASSWORD_LENGTH} characters")
    return _hasher().hash(plain)


def verify_password(password_hash: str, plain: str) -> bool:
    if len(plain) > MAX_PASSWORD_LENGTH:
        return False
    try:
        return _hasher().verify(password_hash, plain)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def needs_rehash(password_hash: str) -> bool:
    try:
        return _hasher().check_needs_rehash(password_hash)
    except InvalidHashError:
        return True


def init_app(app) -> None:
    """Build the hasher and the dummy hash at startup, so the first login for an unknown user
    is not slower (and distinguishable) because of a one-time hash computation."""
    with app.app_context():
        app.extensions.pop(_HASHER_EXTENSION, None)
        app.extensions[_DUMMY_HASH_EXTENSION] = _hasher().hash(secrets.token_urlsafe(32))


def dummy_hash() -> str:
    return current_app.extensions[_DUMMY_HASH_EXTENSION]


def verify_dummy(plain: str) -> bool:
    """Spend the same time as a real verification when there is no hash to check (unknown user).

    Always returns False.
    """
    verify_password(dummy_hash(), plain[:MAX_PASSWORD_LENGTH])
    return False


def validate_new_password(
    new_password: str, *, username: str, current_hash: str | None = None, field: str = "newPassword"
) -> None:
    """Policy for setting/changing a password; raises ValidationFailedError on ``field``."""
    if len(new_password) < MIN_PASSWORD_LENGTH:
        raise ValidationFailedError(field, f"Password must be at least {MIN_PASSWORD_LENGTH} characters long.")
    if len(new_password) > MAX_PASSWORD_LENGTH:
        raise ValidationFailedError(field, f"Password must be at most {MAX_PASSWORD_LENGTH} characters long.")
    lowered = new_password.lower()
    if username and username.lower() in lowered:
        raise ValidationFailedError(field, "Password must not contain the username.")
    if any(len(part) >= 3 and part in lowered for part in username_parts(username.lower())):
        raise ValidationFailedError(field, "Password must not contain parts of the username.")
    if current_hash and verify_password(current_hash, new_password):
        raise ValidationFailedError(field, "New password must differ from the current one.")
