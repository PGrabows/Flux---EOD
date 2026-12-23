from datetime import date, datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app import create_app
from app.config import Settings
from app.extensions import db
from app.models.user import Role, User, UserRole
from app.models.document import Document
from app.services import document_catalog_service, document_number_service, password_service, rbac_service
from app.utils.clock import CLOCK_EXTENSION

TEST_PASSWORD = "Correct-Horse-Battery-42"


class FakeClock:
    def __init__(self, now: datetime):
        self.now = now

    def __call__(self) -> datetime:
        return self.now

    def advance(self, **kwargs) -> None:
        self.now += timedelta(**kwargs)


@pytest.fixture(autouse=True)
def _isolated_environment(monkeypatch):
    """Tests that build the config from os.environ must not see a developer's backend/.env,
    which app.config loads with load_dotenv() at import (e.g. AUTH_COOKIE_SECURE=false)."""
    for name in Settings.model_fields:
        monkeypatch.delenv(name, raising=False)


@pytest.fixture
def app(tmp_path, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    # A temporary SQLite file per test (":memory:" does not work well with several connections).
    app = create_app("testing", {"DATABASE_URI": f"sqlite:///{tmp_path / 'test.db'}"})
    with app.app_context():
        db.create_all()
        yield app
        db.session.remove()
        db.engine.dispose()


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def clock(app):
    fake = FakeClock(datetime(2026, 12, 17, 12, 0, tzinfo=timezone.utc))
    app.extensions[CLOCK_EXTENSION] = fake
    return fake


@pytest.fixture
def rbac(app):
    rbac_service.seed_rbac()
    db.session.commit()


@pytest.fixture
def make_user(app, rbac):
    def factory(username="jan.kowalski", *, roles=("Viewer",), password=TEST_PASSWORD, **fields):
        user = User(
            username=username,
            display_name=fields.pop("display_name", username.replace(".", " ").title()),
            password_hash=password_service.hash_password(password) if password else None,
            **fields,
        )
        db.session.add(user)
        db.session.flush()
        for role_name in roles:
            role = db.session.scalar(select(Role).where(Role.name == role_name))
            db.session.add(UserRole(user_id=user.id, role_id=role.id))
        db.session.commit()
        return user

    return factory


@pytest.fixture
def catalog(app):
    document_catalog_service.seed_catalog()
    db.session.commit()


@pytest.fixture
def make_document(catalog):
    """A registered document without files."""

    def factory(owner, title="Dokument", **fields):
        document_type = document_catalog_service.find_type(fields.pop("type", "contract"))
        doc = Document(
            number=document_number_service.next_number(2026),
            title=title,
            search_text=title.lower(),
            description="Opis",
            type=document_type,
            subtype=document_catalog_service.find_subtype(fields.pop("subtype", "nda"), document_type),
            status=document_catalog_service.initial_status(document_type),
            registered_at=date(2026, 12, 17),
            created_by=owner.id,
            department_id=fields.pop("department_id", owner.department_id),
            **fields,
        )
        db.session.add(doc)
        db.session.commit()
        return doc

    return factory


def login(client, username="jan.kowalski", password=TEST_PASSWORD, **extra):
    return client.post("/api/auth/login", json={"username": username, "password": password, **extra})
