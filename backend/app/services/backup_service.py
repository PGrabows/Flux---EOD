"""Online SQLite backup (sqlite3 Connection.backup is safe while the app is running)."""

import os
import sqlite3
from datetime import datetime
from pathlib import Path

from sqlalchemy.engine import make_url

BACKUP_PREFIX = "fluxis-"
BACKUP_SUFFIX = ".db"


class BackupError(RuntimeError):
    pass


def sqlite_database_path(database_uri: str) -> Path:
    url = make_url(database_uri)
    if url.get_backend_name() != "sqlite":
        raise BackupError(
            f"backup-db supports only SQLite (DATABASE_URI uses '{url.get_backend_name()}'); "
            "use the database server's own backup tools."
        )
    if not url.database or url.database == ":memory:" or url.database.startswith("file::memory:"):
        raise BackupError("backup-db needs a file-based SQLite database, not an in-memory one.")
    path = Path(url.database)
    if not path.is_file():
        raise BackupError(f"SQLite database file not found: {path}")
    return path


def backup_sqlite(source: Path, out_dir: Path, now: datetime, keep: int) -> tuple[Path, list[Path]]:
    """Copy ``source`` to ``out_dir/fluxis-<UTC timestamp>.db`` and keep the newest ``keep`` backups.

    Returns the new file and the removed old backups.
    """
    if keep < 1:
        raise BackupError("keep must be at least 1")
    out_dir.mkdir(parents=True, exist_ok=True)
    target = out_dir / f"{BACKUP_PREFIX}{now.strftime('%Y%m%dT%H%M%SZ')}{BACKUP_SUFFIX}"
    if target.exists():
        raise BackupError(f"Backup file already exists: {target}")

    partial = target.with_suffix(".partial")
    source_conn = sqlite3.connect(f"file:{source}?mode=ro", uri=True)
    try:
        target_conn = sqlite3.connect(partial)
        try:
            source_conn.backup(target_conn)
            if target_conn.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                raise BackupError("Backup integrity check failed.")
            # The copy keeps WAL mode from the source; a standalone file is easier to restore.
            target_conn.execute("PRAGMA journal_mode=DELETE")
        finally:
            target_conn.close()
    except BaseException:
        partial.unlink(missing_ok=True)
        raise
    finally:
        source_conn.close()
    os.chmod(partial, 0o600)  # contains personal data and password hashes
    partial.replace(target)

    backups = sorted(out_dir.glob(f"{BACKUP_PREFIX}*{BACKUP_SUFFIX}"))
    removed = backups[:-keep]
    for old in removed:
        old.unlink()
    return target, removed
