from datetime import timedelta

from sqlalchemy import func, select

from app.extensions import db
from app.models.auth import LoginLockout
from app.models.workflow import AuditLog
from app.services import lockout_service, session_service
from app.services.auth_providers import LocalPasswordProvider
from tests.conftest import TEST_PASSWORD, login


def _attempt_and_fail(username, now):
    """One failed login as auth_service does it: reserve, then keep it as a failure."""
    lock = lockout_service.reserve_attempt(username, now)
    if lock is not None:
        return lock
    return lockout_service.register_failure(username, now)


def _fail(username, clock, times=1):
    results = [_attempt_and_fail(username, clock.now) for _ in range(times)]
    db.session.commit()
    return results


def _row(username="jan.kowalski"):
    return db.session.get(LoginLockout, username, populate_existing=True)


def _audit_count(action):
    return db.session.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.action == action))


def test_five_failures_apply_temporary_lock(app, clock):
    results = _fail("jan.kowalski", clock, 5)

    assert results == [None, None, None, None, lockout_service.TEMPORARY]
    state = lockout_service.get_state("jan.kowalski", clock.now)
    assert state.is_locked and not state.permanent
    assert state.locked_until == clock.now + timedelta(minutes=5)
    assert state.retry_after_seconds == 300
    assert (_row().stage, _row().failed_count) == (1, 0)
    assert _audit_count("auth.lockout.temporary") == 1


def test_attempts_during_lock_are_rejected_and_not_counted(app, clock):
    _fail("jan.kowalski", clock, 5)

    results = _fail("jan.kowalski", clock, 3)

    assert all(isinstance(result, lockout_service.LockState) and result.is_locked for result in results)
    assert _row().failed_count == 0


def test_temporary_lock_expires_and_retry_after_rounds_up(app, clock):
    _fail("jan.kowalski", clock, 5)
    clock.advance(minutes=4, seconds=59, milliseconds=500)
    assert lockout_service.get_state("jan.kowalski", clock.now).retry_after_seconds == 1
    clock.advance(seconds=0.5)
    assert not lockout_service.get_state("jan.kowalski", clock.now).is_locked


def test_second_stage_applies_permanent_lock_and_revokes_sessions(app, make_user, clock):
    user = make_user()
    raw_token, _ = session_service.create_session(user, None, None)
    db.session.commit()
    _fail("jan.kowalski", clock, 5)
    clock.advance(minutes=5)

    results = _fail("jan.kowalski", clock, 5)

    assert results[-1] == lockout_service.PERMANENT
    state = lockout_service.get_state("jan.kowalski", clock.now)
    assert state.permanent and state.locked_at == clock.now and state.retry_after_seconds is None
    assert session_service.resolve_session(raw_token) is None
    assert _audit_count("auth.lockout.permanent") == 1
    assert _audit_count("auth.session.revoked") == 1
    clock.advance(days=365)
    assert lockout_service.get_state("jan.kowalski", clock.now).permanent


def test_success_resets_count_and_stage(app, clock):
    _fail("jan.kowalski", clock, 5)
    clock.advance(minutes=5)
    _fail("jan.kowalski", clock, 3)

    assert lockout_service.reserve_attempt("jan.kowalski", clock.now) is None
    assert lockout_service.complete_success("jan.kowalski", clock.now) is True
    db.session.commit()

    assert (_row().failed_count, _row().stage, _row().locked_until) == (0, 0, None)
    assert _fail("jan.kowalski", clock, 5)[-1] == lockout_service.TEMPORARY  # stage 0 again


def test_release_gives_the_reservation_back(app, clock):
    _fail("jan.kowalski", clock, 2)
    lockout_service.reserve_attempt("jan.kowalski", clock.now)
    assert _row().failed_count == 3

    lockout_service.release_attempt("jan.kowalski", clock.now)

    assert _row().failed_count == 2


def test_reservations_in_flight_cap_verified_attempts(app, clock):
    """With 4 failures, only one more attempt may be verified until it completes."""
    _fail("jan.kowalski", clock, 4)

    first = lockout_service.reserve_attempt("jan.kowalski", clock.now)
    second = lockout_service.reserve_attempt("jan.kowalski", clock.now)

    assert first is None
    assert second.is_locked and second.retry_after_seconds == 300


def test_unknown_usernames_lock_the_same_way(app, clock):
    assert _fail("nie.istnieje", clock, 5)[-1] == lockout_service.TEMPORARY
    clock.advance(minutes=5)
    assert _fail("nie.istnieje", clock, 5)[-1] == lockout_service.PERMANENT


def test_unlock_removes_state(app, clock):
    _fail("jan.kowalski", clock, 5)

    assert lockout_service.unlock("jan.kowalski") is True
    db.session.commit()
    assert not lockout_service.get_state("jan.kowalski", clock.now).is_locked
    assert lockout_service.unlock("jan.kowalski") is False


def test_lock_applied_by_a_parallel_request_wins_over_a_correct_password(client, make_user, clock, monkeypatch):
    """Pentest S2 race: a correct guess is verified while a parallel failure applies the lock."""
    make_user()
    for _ in range(3):
        login(client, password="wrong")
    real_authenticate = LocalPasswordProvider.authenticate

    def authenticate_with_parallel_failure(self, user, password):
        # Another worker's failed attempt lands between our step 3 and step 7 (4 + ours = 5).
        _fail("jan.kowalski", clock, 1)
        return real_authenticate(self, user, password)

    monkeypatch.setattr(LocalPasswordProvider, "authenticate", authenticate_with_parallel_failure)
    response = login(client)

    assert response.status_code == 423
    assert response.get_json()["error"]["code"] == "account_temporarily_locked"
    assert lockout_service.get_state("jan.kowalski", clock.now).is_locked
    assert "Set-Cookie" not in response.headers


def test_parallel_attempt_is_rejected_while_last_slot_is_in_flight(client, make_user, clock, monkeypatch):
    make_user()
    for _ in range(4):
        login(client, password="wrong")
    parallel = []
    real_authenticate = LocalPasswordProvider.authenticate

    def authenticate_with_parallel_attempt(self, user, password):
        parallel.append(lockout_service.reserve_attempt("jan.kowalski", clock.now))
        return real_authenticate(self, user, password)

    monkeypatch.setattr(LocalPasswordProvider, "authenticate", authenticate_with_parallel_attempt)
    response = login(client, password=TEST_PASSWORD)

    assert parallel[0].is_locked  # the parallel guess was not verified
    assert response.status_code == 200
    assert (_row().failed_count, _row().stage) == (0, 0)
