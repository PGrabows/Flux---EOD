from datetime import timedelta

from app.extensions import db
from app.models.auth import LoginLockout, UserSession
from app.services import session_service


def test_create_session_stores_only_token_hash(make_user, clock):
    user = make_user()

    raw_token, session = session_service.create_session(user, "203.0.113.9", "x" * 300)
    db.session.commit()

    assert session.token_hash == session_service.hash_token(raw_token) != raw_token
    assert db.session.query(UserSession).filter_by(token_hash=raw_token).count() == 0
    assert session.csrf_token and session.csrf_token != raw_token
    assert session.idle_expires_at == clock.now + timedelta(minutes=30)
    assert len(session.user_agent) == 255


def test_each_session_gets_a_new_token(make_user, clock):
    user = make_user()

    first, _ = session_service.create_session(user, None, None)
    second, _ = session_service.create_session(user, None, None)

    assert first != second


def test_idle_expiry(make_user, clock):
    raw_token, _ = session_service.create_session(make_user(), None, None)
    db.session.commit()

    clock.advance(minutes=29, seconds=59)
    assert session_service.resolve_session(raw_token) is not None  # touch: expiry slides
    clock.advance(minutes=30)
    assert session_service.resolve_session(raw_token) is None


def test_touch_writes_at_most_once_per_interval(make_user, clock):
    raw_token, session = session_service.create_session(make_user(), None, None)
    db.session.commit()
    created_expiry = session.idle_expires_at

    clock.advance(seconds=59)
    assert session_service.resolve_session(raw_token).idle_expires_at == created_expiry
    clock.advance(seconds=1)
    assert session_service.resolve_session(raw_token).idle_expires_at == clock.now + timedelta(minutes=30)


def test_rejects_unknown_revoked_inactive_and_permanently_locked(make_user, clock):
    user = make_user()
    raw_token, session = session_service.create_session(user, None, None)
    db.session.commit()

    assert session_service.resolve_session(None) is None
    assert session_service.resolve_session("unknown") is None
    assert session_service.resolve_session("x" * 1000) is None

    user.is_active = False
    db.session.commit()
    assert session_service.resolve_session(raw_token) is None

    user.is_active = True
    db.session.add(LoginLockout(username_normalized=user.username, permanently_locked_at=clock.now))
    db.session.commit()
    assert session_service.resolve_session(raw_token) is None

    db.session.delete(db.session.get(LoginLockout, user.username))
    db.session.commit()
    assert session_service.resolve_session(raw_token) is not None
    session_service.revoke_session(session)
    db.session.commit()
    assert session_service.resolve_session(raw_token) is None


def test_revoke_all_for_user_keeps_excepted_session(make_user, clock):
    user, other = make_user(), make_user("anna.nowak")
    keep_token, keep = session_service.create_session(user, None, None)
    drop_token, _ = session_service.create_session(user, None, None)
    other_token, _ = session_service.create_session(other, None, None)
    db.session.commit()

    assert session_service.revoke_all_for_user(user.id, except_session_id=keep.id) == 1
    db.session.commit()

    assert session_service.resolve_session(keep_token) is not None
    assert session_service.resolve_session(drop_token) is None
    assert session_service.resolve_session(other_token) is not None
