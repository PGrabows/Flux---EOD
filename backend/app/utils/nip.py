import re

_WEIGHTS = (6, 5, 7, 2, 3, 4, 5, 6, 7)


def normalize_nip(value: str) -> str:
    """Without spaces, dashes and the "PL" prefix: "PL 526-025-09-95" -> "5260250995"."""
    return re.sub(r"^PL", "", re.sub(r"[\s\-\u2010-\u2015]", "", value), flags=re.IGNORECASE)


def is_valid_nip(nip: str) -> bool:
    """10 ASCII digits with a correct check digit."""
    if not re.fullmatch(r"[0-9]{10}", nip) or nip == "0" * 10:
        return False
    return sum(int(digit) * weight for digit, weight in zip(nip, _WEIGHTS)) % 11 == int(nip[9])
