"""Cleaning of user text and its normalization for search."""

import re
import unicodedata

_DASHES = re.compile("[\u2010-\u2015]")
_WHITESPACE = re.compile(r"\s+")
# Letters that are drawn as nothing (Hangul fillers).
_INVISIBLE = "\u115f\u1160\u3164\uffa0"


def _is_hidden(char: str) -> bool:
    # C* = control, format, surrogate, private use, unassigned; Zl/Zp = line and paragraph separators.
    category = unicodedata.category(char)
    return category[0] == "C" or category in ("Zl", "Zp") or char in _INVISIBLE


def remove_hidden(value: str, keep: str = "") -> str:
    """Without control and invisible characters, which can fake or hide a part of the text."""
    return "".join(char for char in value if char in keep or not _is_hidden(char))


def clean_line(value: str) -> str:
    """One line of visible text with single spaces."""
    return " ".join(remove_hidden(value, keep="\t\n\r").split())


def clean_multiline(value: str) -> str:
    return remove_hidden(value.replace("\r\n", "\n"), keep="\t\n").strip()


def normalize_for_search(value: str) -> str:
    """Keep in step with normalizeForSearch in frontend/src/lib/search.ts.
    No diacritics (also "ł"), plain dashes, single spaces, lower case."""
    decomposed = unicodedata.normalize("NFD", value)
    text = "".join(char for char in decomposed if not unicodedata.combining(char))
    text = text.replace("ł", "l").replace("Ł", "L")
    return _WHITESPACE.sub(" ", _DASHES.sub("-", text)).lower().strip()
