"""Private file storage under UPLOAD_FOLDER.

Files get random names, are written completely before they become visible, and are never changed
afterwards. The database keeps only the key relative to UPLOAD_FOLDER.
"""

import contextlib
import errno
import hashlib
import os
import shutil
import time
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO
from uuid import uuid4

from flask import current_app
from werkzeug.exceptions import RequestEntityTooLarge

from app.errors import InsufficientStorageError, ValidationFailedError

MAX_FILE_BYTES = 16 * 1024 * 1024
_CHUNK_BYTES = 1024 * 1024
_TEMP_DIR = "tmp"
# check(): newer files without a database row may belong to an upload in progress.
_ORPHAN_MIN_AGE_SECONDS = 3600


@dataclass(frozen=True)
class FileType:
    mime_type: str
    extension: str
    signature: bytes
    # Content types that browsers send for this type.
    declared: frozenset[str]


_PDF = FileType("application/pdf", "pdf", b"%PDF-", frozenset({"application/pdf", "application/x-pdf"}))
_PNG = FileType("image/png", "png", b"\x89PNG\r\n\x1a\n", frozenset({"image/png", "image/x-png"}))
_JPEG = FileType("image/jpeg", "jpg", b"\xff\xd8\xff", frozenset({"image/jpeg", "image/jpg", "image/pjpeg"}))
FILE_TYPES = {"pdf": _PDF, "png": _PNG, "jpg": _JPEG, "jpeg": _JPEG}
# The browser does not know the type.
_UNDECLARED = {"", "application/octet-stream"}


@dataclass(frozen=True)
class StoredFile:
    key: str
    mime_type: str
    size_bytes: int
    sha256: str


def save(stream: BinaryIO, extension: str, declared_type: str = "") -> StoredFile:
    """Store a file whose extension, declared type and content agree. 422 for a wrong or empty
    file, 413 above the size limit, 507 when the disk is (nearly) full."""
    file_type = FILE_TYPES.get(extension)
    if file_type is None:
        raise ValidationFailedError("file", "Allowed file types: PDF, PNG, JPEG.")
    if declared_type not in _UNDECLARED and declared_type not in file_type.declared:
        raise ValidationFailedError("file", "The declared file type does not match the file extension.")

    root = _root()
    file_id = str(uuid4())
    key = f"{file_id[:2]}/{file_id}.{file_type.extension}"
    temp, target = root / _TEMP_DIR / f"{file_id}.part", root / key
    try:
        for directory in (temp.parent, target.parent):
            directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        _require_free_space(root)
        size, sha256 = _write(stream, temp, file_type)
        os.replace(temp, target)
        _fsync_directory(target.parent)
    except OSError as exc:
        if exc.errno in (errno.ENOSPC, errno.EDQUOT):
            raise InsufficientStorageError() from exc
        raise
    finally:
        with contextlib.suppress(OSError):
            temp.unlink(missing_ok=True)
    return StoredFile(key, file_type.mime_type, size, sha256)


def path_of(key: str) -> Path:
    """Absolute path of a stored file; never outside UPLOAD_FOLDER."""
    root = _root()
    path = (root / key).resolve()
    if not path.is_relative_to(root) or path == root:
        raise ValueError("Storage key points outside the upload folder.")
    return path


def discard(key: str) -> None:
    """Remove a file whose database row was not saved. Never raises: it runs during error handling."""
    try:
        path_of(key).unlink(missing_ok=True)
    except OSError:
        current_app.logger.warning("Could not remove the unused file %s", key)


def check(
    expected: Iterable[tuple[str, int, str]], *, checksums: bool = False
) -> tuple[list[str], list[str], list[str]]:
    """Compare stored files with ``(key, size, sha256)`` from the database; read-only.
    Returns keys that are missing, keys whose size (with ``checksums``: or content) differs, and
    files without a row. ``checksums`` reads every file."""
    root = _root()
    known, missing, damaged = set(), [], []
    for key, size, sha256 in expected:
        known.add(key)
        try:
            path = path_of(key)
            if path.stat().st_size != size or (checksums and _sha256(path) != sha256):
                damaged.append(key)
        except FileNotFoundError:
            missing.append(key)
    limit = time.time() - _ORPHAN_MIN_AGE_SECONDS
    orphans = []
    for path in root.rglob("*"):
        key = path.relative_to(root).as_posix()
        with contextlib.suppress(FileNotFoundError):
            if path.is_file() and key not in known and path.stat().st_mtime < limit:
                orphans.append(key)
    return sorted(missing), sorted(damaged), sorted(orphans)


def _root() -> Path:
    return Path(current_app.config["UPLOAD_FOLDER"]).resolve()


def _sha256(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def _require_free_space(root: Path) -> None:
    if shutil.disk_usage(root).free < current_app.config["STORAGE_MIN_FREE_MB"] * 1024 * 1024:
        raise InsufficientStorageError()


def _write(stream: BinaryIO, path: Path, file_type: FileType) -> tuple[int, str]:
    digest, size = hashlib.sha256(), 0
    with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as output:
        while chunk := stream.read(_CHUNK_BYTES):
            if size == 0 and not chunk.startswith(file_type.signature):
                raise ValidationFailedError("file", "The file content does not match its type.")
            size += len(chunk)
            if size > MAX_FILE_BYTES:
                raise RequestEntityTooLarge("A file can have at most 16 MB.")
            digest.update(chunk)
            output.write(chunk)
        if size == 0:
            raise ValidationFailedError("file", "The file is empty.")
        output.flush()
        os.fsync(output.fileno())
    return size, digest.hexdigest()


def _fsync_directory(directory: Path) -> None:
    descriptor = os.open(directory, os.O_RDONLY)
    try:
        os.fsync(descriptor)
    finally:
        os.close(descriptor)
