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
