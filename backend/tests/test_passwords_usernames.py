import pytest
from argon2 import PasswordHasher

from app.errors import ValidationFailedError
from app.models.user import User
from app.services import password_service
from app.services.auth_providers import LocalPasswordProvider, get_provider
from app.utils.usernames import is_valid_username, login_key, normalize_username, transliterate_username


def test_hash_and_verify(app):
    hashed = password_service.hash_password("Correct-Horse-Battery-42")

    assert hashed.startswith("$argon2id$")
    assert password_service.verify_password(hashed, "Correct-Horse-Battery-42")
    assert not password_service.verify_password(hashed, "wrong")
    assert not password_service.verify_password("not-a-hash", "x")


def test_password_length_limit(app):
    with pytest.raises(password_service.PasswordTooLongError):
        password_service.hash_password("x" * 1025)
    hashed = password_service.hash_password("x" * 1024)
    assert not password_service.verify_password(hashed, "x" * 1025)


def test_needs_rehash_when_parameters_change(app):
    old_hash = PasswordHasher(time_cost=2, memory_cost=16, parallelism=1).hash("Correct-Horse-Battery-42")

    assert password_service.needs_rehash(old_hash)
    assert not password_service.needs_rehash(password_service.hash_password("Correct-Horse-Battery-42"))


def test_dummy_verification_always_fails(app):
    assert password_service.verify_dummy("anything") is False


@pytest.mark.parametrize(
    "password, message",
    [
        ("short", "at least 12"),
        ("x" * 1025, "at most 1024"),
        ("my-jan.kowalski-pass", "username"),
        ("Kowalski-2026-secret", "parts"),
        ("JAN-is-very-secret", "parts"),
    ],
)
def test_password_policy_rejects(app, password, message):
    with pytest.raises(ValidationFailedError) as excinfo:
        password_service.validate_new_password(password, username="jan.kowalski")

    assert excinfo.value.details[0]["field"] == "newPassword"
    assert message in excinfo.value.details[0]["message"]


def test_password_policy_requires_a_different_password(app):
    current = password_service.hash_password("Correct-Horse-Battery-42")

    with pytest.raises(ValidationFailedError, match="validation"):
        password_service.validate_new_password("Correct-Horse-Battery-42", username="jan.kowalski", current_hash=current)
    password_service.validate_new_password("Another-Horse-Battery-43", username="jan.kowalski", current_hash=current)


def test_local_provider(app):
    provider = LocalPasswordProvider()
    user = User(username="jan.kowalski", password_hash=password_service.hash_password("Correct-Horse-Battery-42"))

    assert provider.authenticate(user, "Correct-Horse-Battery-42")
    assert not provider.authenticate(user, "wrong")
    assert not provider.authenticate(None, "Correct-Horse-Battery-42")
    assert not provider.authenticate(User(username="x.y", password_hash=None), "anything")


def test_ldap_users_cannot_log_in_yet(app):
    user = User(username="jan.kowalski", auth_source="ldap", password_hash=None)

    assert not get_provider(user).authenticate(user, "anything")


def test_normalization_and_login_key():
    assert normalize_username("  Jan.Kowalski ") == "jan.kowalski"
    assert login_key("A" * 100) == "a" * 64


@pytest.mark.parametrize(
    "raw, expected",
    [("łukasz.żak", "lukasz.zak"), ("Łukasz.Żak", "lukasz.zak"), ("Zofia.Gęślą-Jaźń", "zofia.gesla-jazn")],
)
def test_transliteration(raw, expected):
    assert transliterate_username(raw) == expected


@pytest.mark.parametrize("username", ["jan.kowalski", "anna.nowak-kowalska", "jan.kowalski2", "a.b"])
def test_valid_usernames(username):
    assert is_valid_username(username)


@pytest.mark.parametrize(
    "username",
    ["jan", "jan.kowalski@x", ".kowalski", "jan.", "jan..kowalski", "jan.kowalski-", "Jan.Kowalski", "łukasz.żak", "2jan.k", "a." + "b" * 63],
)
def test_invalid_usernames(username):
    assert not is_valid_username(username)
