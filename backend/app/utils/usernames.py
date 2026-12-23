"""Username helpers. Format: ``firstname.lastname`` (ASCII, lower case), see AUTH_BACKEND_PLAN §2.1.

The format is validated only when an account is created or renamed, never on login.
"""

import re
import unicodedata

USERNAME_MAX_LENGTH = 64
USERNAME_PATTERN = re.compile(r"^[a-z]+(?:-[a-z]+)*\.[a-z]+(?:-[a-z]+)*[0-9]*$")

# Letters that do not decompose into "base letter + combining mark" in Unicode.
_SPECIAL_LETTERS = str.maketrans({"ł": "l", "ß": "ss", "æ": "ae", "ø": "o", "œ": "oe", "đ": "d"})


def normalize_username(raw: str) -> str:
    """Normalization used for storage, lookup and lockout keys: strip + lower."""
    return raw.strip().lower()


def login_key(raw: str) -> str:
    """Normalized username truncated to the column size (may not belong to any user)."""
    return normalize_username(raw)[:USERNAME_MAX_LENGTH]


def transliterate_username(raw: str) -> str:
    """Normalize and transliterate to ASCII, e.g. ``Łukasz.Żak`` -> ``lukasz.zak``."""
    decomposed = unicodedata.normalize("NFKD", normalize_username(raw).translate(_SPECIAL_LETTERS))
    return "".join(char for char in decomposed if not unicodedata.combining(char))


def is_valid_username(username: str) -> bool:
    return len(username) <= USERNAME_MAX_LENGTH and USERNAME_PATTERN.fullmatch(username) is not None


def username_parts(username: str) -> list[str]:
    """Name parts, e.g. ``anna.nowak-kowalska2`` -> ``["anna", "nowak", "kowalska"]``."""
    return [part for part in re.split(r"[.\-0-9]+", username) if part]
