import pytest
import sqlalchemy as sa
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from flask_migrate import downgrade, upgrade

from app import create_app
from app.extensions import db

NEW_AUTH_TABLES = {"user_sessions", "login_attempts", "login_lockouts"}


def test_upgrade_on_empty_database_matches_models(tmp_path):
    app = create_app("testing", {"DATABASE_URI": f"sqlite:///{tmp_path / 'migrated.db'}"})

    with app.app_context():
        upgrade()
        with db.engine.connect() as conn:
            context = MigrationContext.configure(conn, opts={"compare_type": True})
            diff = compare_metadata(context, db.metadata)
            tables = set(sa.inspect(conn).get_table_names())
        db.engine.dispose()

    assert diff == []
    assert NEW_AUTH_TABLES <= tables
    assert set(db.metadata.tables) <= tables


def test_downgrade_to_base_and_upgrade_again(tmp_path):
    app = create_app("testing", {"DATABASE_URI": f"sqlite:///{tmp_path / 'roundtrip.db'}"})

    with app.app_context():
        upgrade()
        downgrade(revision="base")
        with db.engine.connect() as conn:
            assert set(sa.inspect(conn).get_table_names()) == {"alembic_version"}
        upgrade()
        with db.engine.connect() as conn:
            assert NEW_AUTH_TABLES <= set(sa.inspect(conn).get_table_names())
        db.engine.dispose()


def test_departments_migration_keeps_existing_rows(tmp_path):
    """A batch (copy-and-drop) migration of ``users`` would cascade-delete roles and sessions."""
    app = create_app("testing", {"DATABASE_URI": f"sqlite:///{tmp_path / 'populated.db'}"})
    now = "2026-12-01 10:00:00"
    rows = (
        f"INSERT INTO users (id, username, display_name, auth_source, is_active, created_at, updated_at) "
        f"VALUES ('u', 'jan.kowalski', 'Jan', 'local', 1, '{now}', '{now}')",
        "INSERT INTO roles (id, name) VALUES ('r', 'Author')",
        "INSERT INTO user_roles (id, user_id, role_id) VALUES ('ur', 'u', 'r')",
        "INSERT INTO documents (id, filename, storage_path, uploaded_by) VALUES ('d', 'a.pdf', '/a', 'u')",
        "INSERT INTO ocr_jobs (id, document_id, status) VALUES ('o', 'd', 'completed')",
    )
    tables = ("users", "roles", "user_roles", "documents", "ocr_jobs")

    def counts():
        with db.engine.connect() as conn:
            assert conn.execute(sa.text("PRAGMA foreign_key_check")).all() == []
            return [conn.execute(sa.text(f"SELECT count(*) FROM {table}")).scalar() for table in tables]

    with app.app_context():
        upgrade(revision="789111011032")
        with db.engine.begin() as conn:
            for row in rows:
                conn.execute(sa.text(row))
        upgrade(revision="a4c1d7e92b30")
        assert counts() == [1] * 5
        downgrade(revision="789111011032")
        assert counts() == [1] * 5
        db.engine.dispose()


def _migrated_to_departments(tmp_path, *rows):
    app = create_app("testing", {"DATABASE_URI": f"sqlite:///{tmp_path / 'registry.db'}"})
    with app.app_context():
        upgrade(revision="a4c1d7e92b30")
        with db.engine.begin() as conn:
            for row in (
                "INSERT INTO users (id, username, display_name, auth_source, is_active, created_at, updated_at) "
                "VALUES ('u', 'anna.admin', 'Anna', 'local', 1, '2026-12-01 10:00:00', '2026-12-01 10:00:00')",
                "INSERT INTO roles (id, name) VALUES ('r', 'SysAdmin')",
                "INSERT INTO user_roles (id, user_id, role_id) VALUES ('ur', 'u', 'r')",
                *rows,
            ):
                conn.execute(sa.text(row))
    return app


def test_registry_migration_keeps_accounts(tmp_path):
    app = _migrated_to_departments(tmp_path)

    with app.app_context():
        upgrade()
        with db.engine.connect() as conn:
            assert conn.execute(sa.text("SELECT count(*) FROM user_roles")).scalar() == 1
            assert conn.execute(sa.text("PRAGMA foreign_key_check")).all() == []
            for table in ("ocr_jobs", "document_workflows"):
                keys = sa.inspect(conn).get_foreign_keys(table)
                assert [key["referred_table"] for key in keys] == ["documents"]
        db.engine.dispose()


def test_registry_migration_stops_when_documents_exist(tmp_path, capfd):
    app = _migrated_to_departments(
        tmp_path, "INSERT INTO documents (id, filename, storage_path, uploaded_by) VALUES ('d', 'a.pdf', '/a', 'u')"
    )

    with app.app_context():
        with pytest.raises(SystemExit):  # Flask-Migrate logs the reason and exits with 1
            upgrade()
        assert "nothing was changed: documents not empty" in capfd.readouterr().err
        with db.engine.connect() as conn:
            assert conn.execute(sa.text("SELECT filename FROM documents")).scalar() == "a.pdf"
            assert conn.execute(sa.text("SELECT version_num FROM alembic_version")).scalar() == "a4c1d7e92b30"
        db.engine.dispose()
