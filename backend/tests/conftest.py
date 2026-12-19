from datetime import datetime, timedelta, timezone

import pytest

from app import create_app
from app.extensions import db
from app.utils.clock import CLOCK_EXTENSION


class FakeClock:
    def __init__(self, now: datetime):
        self.now = now

    def __call__(self) -> datetime:
        return self.now

    def advance(self, **kwargs) -> None:
        self.now += timedelta(**kwargs)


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
