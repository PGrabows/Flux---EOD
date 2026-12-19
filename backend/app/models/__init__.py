# Import every model module so that db.metadata (and Alembic autogenerate) sees all tables.
from app.models import auth, document, user, workflow  # noqa: F401
