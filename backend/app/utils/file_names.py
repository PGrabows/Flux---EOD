import re
import unicodedata

# Bytes, not characters: an encoded name also has to fit in a response header.
MAX_BYTES = 255
# Letters that are drawn as nothing (Hangul fillers).
_INVISIBLE = "\u115f\u1160\u3164\uffa0"


def _cut(text: str, max_bytes: int) -> str:
    return text.encode()[:max_bytes].decode("utf-8", "ignore").rstrip()


def _is_hidden(char: str) -> bool:
    # C* = control, format, surrogate, private use, unassigned; Zl/Zp = line and paragraph separators.
    category = unicodedata.category(char)
    return category[0] == "C" or category in ("Zl", "Zp") or char in _INVISIBLE


def clean_file_name(name: str) -> str:
    """Display name of an uploaded file: last path part, NFC, without control or invisible
    formatting characters (e.g. right-to-left override, which can disguise an extension).
    It is only metadata; files are never stored under this name."""
    name = re.split(r"[/\\]", unicodedata.normalize("NFC", name))[-1]
    name = "".join(c for c in name if not _is_hidden(c))
    name = " ".join(name.split()).strip(". ")
    stem, dot, extension = name.rpartition(".")
    if not dot or len(extension) > 10:
        return _cut(name, MAX_BYTES)
    return f"{_cut(stem, MAX_BYTES - len(extension.encode()) - 1)}.{extension}"


def file_extension(name: str) -> str:
    return name.rpartition(".")[2].lower() if "." in name else ""
