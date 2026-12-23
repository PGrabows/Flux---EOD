"""Search normalization; keep in step with normalizeForSearch in frontend/src/lib/search.ts."""

import re
import unicodedata

_DASHES = re.compile("[\u2010-\u2015]")
_WHITESPACE = re.compile(r"\s+")


def normalize_for_search(value: str) -> str:
    """No diacritics (also "ł"), plain dashes, single spaces, lower case."""
    decomposed = unicodedata.normalize("NFD", value)
    text = "".join(char for char in decomposed if not unicodedata.combining(char))
    text = text.replace("ł", "l").replace("Ł", "L")
    return _WHITESPACE.sub(" ", _DASHES.sub("-", text)).lower().strip()
