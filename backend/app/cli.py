"""CLI commands: ``flask auth ...`` and ``flask ops ...`` (thin layer over the services)."""

import getpass
from pathlib import Path

import click
from flask.cli import AppGroup
from pydantic import ValidationError

from app.errors import NotFoundError, ValidationFailedError
from app.extensions import db
from app.services import attachment_service, backup_service, document_catalog_service, password_service, rbac_service, search_service, session_service, user_service
from app.utils.clock import get_clock
from app.utils.usernames import login_key

auth_cli = AppGroup("auth", help="Authentication and RBAC administration.")


@auth_cli.command("seed-rbac")
def seed_rbac_command():
    """Create roles, permission keys and their links from the RBAC matrix (idempotent)."""
    created = rbac_service.seed_rbac()
    db.session.commit()
    click.echo(
        f"RBAC seed: {created['roles']} roles, {created['permissions']} permissions, "
        f"{created['links']} role-permission links created."
    )


def _fail(exc: Exception, hint: str | None = None):
    """ClickException from a service error (no traceback, no input values)."""
    if isinstance(exc, ValidationFailedError):
        message = "; ".join(f"{d['field']}: {d['message']}" for d in exc.details)
    elif isinstance(exc, ValidationError):
        message = "; ".join(
            f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in exc.errors(include_input=False, include_url=False)
        )
    else:
        message = str(exc)
    raise click.ClickException(f"{message}{f' ({hint})' if hint else ''}") from None


def _seed_hint(exc: Exception) -> str | None:
    if isinstance(exc, ValidationFailedError) and "Unknown role" in str(exc.details):
        return 'run "flask auth seed-rbac" first'
    return None


def _create_local_user(username, display_name, email, roles, audit_action):
    try:
        normalized = user_service.check_new_user(username, email, roles)
    except (ValidationFailedError, ValidationError) as exc:
        _fail(exc, _seed_hint(exc))
    if normalized != username:
        click.echo(f"Username normalized to: {normalized}")
    password = getpass.getpass("Password: ")
    try:
        password_service.validate_new_password(password, username=normalized, field="password")
    except ValidationFailedError as exc:
        _fail(exc)
    if getpass.getpass("Repeat password: ") != password:
        raise click.ClickException("Passwords do not match.")
    data = {"username": normalized, "displayName": display_name, "email": email, "password": password, "roles": roles}
    try:
        return user_service.create_local_user(data, actor=None, system_actor="cli", audit_action=audit_action)
    except (ValidationFailedError, ValidationError) as exc:
        _fail(exc, _seed_hint(exc))


@auth_cli.command("create-admin")
@click.option("--username", required=True, help='Login in the form "firstname.lastname".')
@click.option("--display-name", required=True, help='Full name, e.g. "Jan Kowalski".')
@click.option("--email", default=None, help="Optional e-mail (informational only).")
def create_admin_command(username: str, display_name: str, email: str | None):
    """Create a local SysAdmin account. The password is read from the terminal, never from arguments."""
    user = _create_local_user(username, display_name, email, ["SysAdmin"], "auth.admin.created")
    click.echo(f"Created SysAdmin {user.username}.")


@auth_cli.command("create-user")
@click.option("--username", required=True, help='Login in the form "firstname.lastname".')
@click.option("--display-name", required=True, help='Full name, e.g. "Jan Kowalski".')
@click.option("--email", default=None, help="Optional e-mail (informational only).")
@click.option("--role", "roles", multiple=True, help="Role code, e.g. Author (repeatable).")
def create_user_command(username: str, display_name: str, email: str | None, roles: tuple[str, ...]):
    """Create a local account with the given roles; the password is read from the terminal."""
    user = _create_local_user(username, display_name, email, list(roles), "user.created")
    click.echo(f"Created {user.username} with roles: {', '.join(sorted(roles)) or '-'}.")


@auth_cli.command("assign-role")
@click.option("--username", required=True)
@click.option("--role", required=True, help="Role code, e.g. Author.")
def assign_role_command(username: str, role: str):
    """Give a role to a user (their sessions are revoked)."""
    try:
        user, changed = user_service.assign_role({"role": role}, actor=None, username=username, system_actor="cli")
    except (ValidationFailedError, ValidationError, NotFoundError) as exc:
        _fail(exc, _seed_hint(exc))
    click.echo(f"Assigned {role} to {user.username}." if changed else f"{user.username} already has {role}.")


@auth_cli.command("unlock")
@click.option("--username", required=True, help="Normalized login, e.g. jan.kowalski.")
def unlock_command(username: str):
    """Emergency unlock (temporary or permanent lock); audited with actor "cli"."""
    normalized = login_key(username)
    had_lockout = user_service.unlock_account(actor=None, username=username, system_actor="cli")
    click.echo(f"Unlocked {normalized}." if had_lockout else f"{normalized} had no lockout state.")


@auth_cli.command("purge-sessions")
def purge_sessions_command():
    """Delete expired/revoked sessions and old login attempts/lockout rows. Run daily."""
    counts = session_service.purge_expired(get_clock()())
    db.session.commit()
    click.echo(
        f"Purged {counts['sessions']} sessions, {counts['attempts']} login attempts, "
        f"{counts['lockouts']} lockout rows."
    )


documents_cli = AppGroup("documents", help="Document registry administration.")


@documents_cli.command("seed")
def seed_documents_command():
    """Create document types, subtypes and statuses (idempotent)."""
    created = document_catalog_service.seed_catalog()
    db.session.commit()
    click.echo(f"Document catalog seed: {created['statuses']} statuses, {created['types']} types created.")


@documents_cli.command("reindex")
def reindex_documents_command():
    """Rebuild the search index of documents and contractors (idempotent)."""
    changed = search_service.reindex()
    click.echo(f"Reindex: {changed['documents']} documents, {changed['contractors']} contractors updated.")


ops_cli = AppGroup("ops", help="Operational tasks.")


@ops_cli.command("backup-db")
@click.option("--out", "out_dir", required=True, type=click.Path(file_okay=False, path_type=Path))
@click.option("--keep", default=14, show_default=True, help="Number of newest backups to keep.")
def backup_db_command(out_dir: Path, keep: int):
    """Online backup of the SQLite database into OUT (keeps the newest KEEP files)."""
    try:
        source = backup_service.sqlite_database_path(str(db.engine.url))
        target, removed = backup_service.backup_sqlite(source, out_dir, get_clock()(), keep)
    except backup_service.BackupError as exc:
        raise click.ClickException(str(exc)) from None
    click.echo(f"Backup written to {target}; removed {len(removed)} old backup(s).")


@ops_cli.command("check-storage")
@click.option("--checksums", is_flag=True, help="Also read every file and compare its SHA-256 (slower).")
def check_storage_command(checksums: bool):
    """Compare uploaded files with the database. Reports only, never deletes. Fails when a file
    is missing or damaged; files without a database row are only a warning."""
    missing, damaged, orphans = attachment_service.check_storage(checksums=checksums)
    for label, keys in (("missing", missing), ("damaged", damaged), ("no database row", orphans)):
        for key in keys:
            click.echo(f"{label}: {key}")
    click.echo(f"Storage check: {len(missing)} missing, {len(damaged)} damaged, {len(orphans)} without a row.")
    if missing or damaged:
        raise SystemExit(1)
