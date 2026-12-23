"""Authentication providers, selected by ``User.auth_source``.

``LocalPasswordProvider`` now; ``LdapProvider`` in phase 6 (until then LDAP users cannot log in).
"""

from typing import Protocol

from app.models.user import User
from app.services import password_service


class AuthProvider(Protocol):
    def authenticate(self, user: User | None, password: str) -> bool: ...


class LocalPasswordProvider:
    def authenticate(self, user: User | None, password: str) -> bool:
        if user is None or not user.password_hash:
            # Same cost as a real check, so timing does not reveal whether the account exists.
            return password_service.verify_dummy(password)
        return password_service.verify_password(user.password_hash, password)


class _UnavailableProvider:
    """For auth sources without a provider yet (LDAP until phase 6): always fails, same cost."""

    def authenticate(self, user: User | None, password: str) -> bool:
        return password_service.verify_dummy(password)


_LOCAL = LocalPasswordProvider()
_UNAVAILABLE = _UnavailableProvider()
_PROVIDERS: dict[str, AuthProvider] = {"local": _LOCAL}


def get_provider(user: User | None) -> AuthProvider:
    """Provider for the user; unknown users and sources without a provider fail via the dummy hash."""
    if user is None:
        return _LOCAL
    return _PROVIDERS.get(user.auth_source, _UNAVAILABLE)
