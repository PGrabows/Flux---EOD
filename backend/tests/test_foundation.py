from datetime import datetime, timedelta, timezone

import pytest
import sqlalchemy as sa
from flask import request

from app import create_app
from app.extensions import db
from app.models.types import UtcDateTime
from app.utils.clock import utcnow


@pytest.fixture
def stamps_table():
    metadata = sa.MetaData()
    table = sa.Table("stamps", metadata, sa.Column("id", sa.Integer, primary_key=True), sa.Column("at", UtcDateTime))
    engine = sa.create_engine("sqlite://")
    metadata.create_all(engine)
    yield engine, table
    engine.dispose()


def test_utcnow_is_aware_utc():
    assert utcnow().tzinfo is timezone.utc


def test_utc_datetime_round_trip_returns_aware_utc(stamps_table):
    engine, table = stamps_table
    warsaw_time = datetime(2026, 12, 17, 15, 30, tzinfo=timezone(timedelta(hours=1)))

    with engine.begin() as conn:
        conn.execute(table.insert().values(id=1, at=warsaw_time))
        stored = conn.execute(sa.select(table.c.at)).scalar_one()

    assert stored == datetime(2026, 12, 17, 14, 30, tzinfo=timezone.utc)
    assert stored.tzinfo is timezone.utc


def test_utc_datetime_rejects_naive_datetime(stamps_table):
    engine, table = stamps_table

    with pytest.raises(sa.exc.StatementError, match="timezone-aware"):
        with engine.begin() as conn:
            conn.execute(table.insert().values(id=1, at=datetime(2026, 12, 17, 15, 30)))


def test_sqlite_pragmas_are_set(app):
    with db.engine.connect() as conn:
        assert conn.exec_driver_sql("PRAGMA journal_mode").scalar() == "wal"
        assert conn.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1
        assert conn.exec_driver_sql("PRAGMA busy_timeout").scalar() == 5000


def _remote_addr_client(app):
    app.add_url_rule("/_t/ip", "health._test_ip", lambda: {"ip": request.remote_addr, "scheme": request.scheme})
    return app.test_client()


def test_forwarded_headers_are_ignored_without_trusted_proxies(app):
    response = _remote_addr_client(app).get(
        "/_t/ip", headers={"X-Forwarded-For": "203.0.113.9", "X-Forwarded-Proto": "https"}
    )

    assert response.get_json() == {"ip": "127.0.0.1", "scheme": "http"}


def test_proxy_fix_trusts_configured_number_of_hops(tmp_path):
    app = create_app("testing", {"DATABASE_URI": f"sqlite:///{tmp_path / 'p.db'}", "TRUSTED_PROXY_HOPS": 2})

    response = _remote_addr_client(app).get(
        "/_t/ip",
        headers={"X-Forwarded-For": "198.51.100.1, 203.0.113.9, 172.18.0.1", "X-Forwarded-Proto": "https, http"},
    )

    # Two trusted hops: the client spoofed the first entry, the host proxy added the real one.
    assert response.get_json() == {"ip": "203.0.113.9", "scheme": "https"}
