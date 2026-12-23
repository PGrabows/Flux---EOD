"""Integration: CSRF/Origin, per-IP throttling, lockout, admin unlock, password change."""

import json
import threading

import pytest
from sqlalchemy import func, select

from app.extensions import db
from app.models.auth import LoginAttempt, LoginLockout, UserSession
from app.models.user import User
from app.models.workflow import AuditLog
from app.services import password_service
from tests.conftest import TEST_PASSWORD, login

NEW_PASSWORD = "Another-Horse-Battery-43"


@pytest.fixture
def user(make_user, clock):
    return make_user("jan.kowalski", roles=("Author",))


@pytest.fixture
def admin(make_user, clock):
    return make_user("anna.admin", roles=("SysAdmin",))


def _csrf(client, username="jan.kowalski", password=TEST_PASSWORD):
    response = login(client, username, password)
    assert response.status_code == 200, response.get_json()
    return {"X-CSRF-Token": response.get_json()["csrfToken"]}


def _code(response):
    return response.get_json()["error"]["code"]


def _audit_count(action):
    return db.session.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.action == action))


# --- CSRF and Origin -------------------------------------------------------------------------


def test_state_changing_request_requires_csrf_token(client, user):
    headers = _csrf(client)

    missing = client.post("/api/auth/logout")
    wrong = client.post("/api/auth/logout", headers={"X-CSRF-Token": "wrong"})

    assert missing.status_code == wrong.status_code == 403
    assert _code(missing) == _code(wrong) == "csrf_failed"
    assert client.post("/api/auth/logout", headers=headers).status_code == 204


def test_safe_methods_do_not_need_csrf_token(client, user):
    _csrf(client)

    assert client.get("/api/auth/me").status_code == 200


def test_login_with_foreign_origin_is_rejected(client, user):
    response = client.post(
        "/api/auth/login",
        json={"username": "jan.kowalski", "password": TEST_PASSWORD},
        headers={"Origin": "https://evil.example"},
    )

    assert response.status_code == 403 and _code(response) == "csrf_failed"
    assert "Set-Cookie" not in response.headers


def test_rejected_origin_is_logged_for_diagnosis(client, user, caplog):
    caplog.set_level("WARNING", logger="fluxis.security")
    client.post(
        "/api/auth/login",
        json={"username": "jan.kowalski", "password": TEST_PASSWORD},
        headers={"Origin": "http://localhost:8080"},
    )

    messages = [r.getMessage() for r in caplog.records if r.name == "fluxis.security"]
    assert len(messages) == 1
    assert "'http://localhost:8080' not in ALLOWED_ORIGINS" in messages[0]
    assert TEST_PASSWORD not in messages[0]


def test_login_with_allowed_origin_or_without_origin(client, user):
    allowed = client.post(
        "/api/auth/login",
        json={"username": "jan.kowalski", "password": TEST_PASSWORD},
        headers={"Origin": "http://localhost"},
    )

    assert allowed.status_code == 200
    assert login(client).status_code == 200


def test_login_needs_no_csrf_token_even_with_an_existing_session(client, user):
    _csrf(client)

    assert login(client).status_code == 200


def test_authenticated_request_with_foreign_origin_is_rejected(client, user):
    headers = _csrf(client)

    response = client.post("/api/auth/logout", headers={**headers, "Origin": "https://evil.example"})

    assert response.status_code == 403 and _code(response) == "csrf_failed"


# --- Per-IP throttling -------------------------------------------------------------------------


def test_31st_failed_attempt_from_one_ip_is_throttled(client, user, clock):
    for index in range(30):
        assert login(client, f"user.number{index}", "wrong").status_code == 401

    response = login(client)  # even the correct password is not verified

    assert response.status_code == 429 and _code(response) == "too_many_requests"
    assert response.headers["Retry-After"] == "900"
    assert _audit_count("auth.login.failure") == 31
    # Throttled attempts are audited but do not extend the throttle window.
    assert db.session.scalar(select(func.count()).select_from(LoginAttempt)) == 30


def test_throttle_window_boundary_and_retry_after(client, user, clock):
    for index in range(30):
        login(client, f"user.number{index}", "wrong")
        clock.advance(seconds=10)
    # Failures at t0 .. t0+290 s (step 10 s); window 15 min; now t0+300 s.

    clock.advance(seconds=599)  # t0+899 s: the oldest failure is still in the window
    throttled = login(client)
    assert throttled.status_code == 429 and throttled.headers["Retry-After"] == "1"

    clock.advance(seconds=1)  # t0+900 s: honouring Retry-After lets the client in
    assert login(client).status_code == 200


def test_x_forwarded_for_is_ignored_without_trusted_proxies(client, user):
    for index in range(30):
        client.post(
            "/api/auth/login",
            json={"username": f"user.number{index}", "password": "wrong"},
            headers={"X-Forwarded-For": f"198.51.100.{index}"},
        )

    response = client.post(
        "/api/auth/login",
        json={"username": "jan.kowalski", "password": TEST_PASSWORD},
        headers={"X-Forwarded-For": "203.0.113.200"},
    )

    assert response.status_code == 429


def test_successful_attempts_do_not_count_towards_throttle(client, user):
    for _ in range(35):
        assert login(client).status_code == 200


# --- Lockout over HTTP -------------------------------------------------------------------------


def test_lockout_flow_returns_same_response_for_any_password(client, user, clock):
    for _ in range(5):
        assert _code(login(client, password="wrong")) == "invalid_credentials"  # 5th still 401

    wrong = login(client, password="wrong")
    correct = login(client)

    for response in (wrong, correct):
        assert response.status_code == 423 and _code(response) == "account_temporarily_locked"
        assert response.headers["Retry-After"] == "300"
    assert wrong.get_data() == correct.get_data()
    assert db.session.get(LoginLockout, "jan.kowalski").failed_count == 0  # locked attempts not counted

    clock.advance(minutes=5)
    assert login(client).status_code == 200


def test_unknown_username_locks_like_a_real_one(client, user, clock):
    for name in ("jan.kowalski", "nie.istnieje"):
        for _ in range(5):
            login(client, name, "wrong")

    real = login(client, "jan.kowalski", "wrong")
    unknown = login(client, "nie.istnieje", "wrong")

    assert real.status_code == unknown.status_code == 423
    assert real.get_data() == unknown.get_data()
    assert real.headers["Retry-After"] == unknown.headers["Retry-After"]


def test_permanent_lock_for_any_password_and_revokes_sessions(app, user, clock):
    session_client, attacker = app.test_client(), app.test_client()
    _csrf(session_client)
    for _ in range(5):
        login(attacker, password="wrong")
    clock.advance(minutes=5)
    for _ in range(5):
        login(attacker, password="wrong")

    for response in (login(attacker, password="wrong"), login(attacker)):
        assert response.status_code == 423 and _code(response) == "account_locked"
        assert "Retry-After" not in response.headers
    assert _code(session_client.get("/api/auth/me")) == "session_expired"
    clock.advance(days=30)
    assert login(attacker).status_code == 423


def test_inactive_account_failures_are_not_counted(client, make_user, clock):
    make_user("jan.kowalski", is_active=False)

    for _ in range(6):
        assert login(client).status_code == 403
    assert db.session.get(LoginLockout, "jan.kowalski", populate_existing=True).failed_count == 0


def test_concurrent_failed_logins_verify_at_most_n_and_lock_once(app, user, clock):
    """Two clients (own connections) send 10 wrong passwords each at the same time."""
    barrier = threading.Barrier(2)
    statuses, errors = [], []

    def worker():
        try:
            thread_client = app.test_client()
            barrier.wait()
            statuses.extend(login(thread_client, password="wrong").status_code for _ in range(10))
        except Exception as exc:  # pragma: no cover - reported below
            errors.append(exc)

    threads = [threading.Thread(target=worker) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert errors == []
    assert sorted(statuses) == [401] * 5 + [423] * 15  # no failure lost, none verified beyond N
    row = db.session.get(LoginLockout, "jan.kowalski", populate_existing=True)
    assert (row.stage, row.failed_count) == (1, 0) and row.locked_until is not None
    assert _audit_count("auth.lockout.temporary") == 1


# --- Admin unlock and lock fields ----------------------------------------------------------------


def _lock_permanently(client, clock, username="jan.kowalski"):
    for _ in range(5):
        login(client, username, "wrong")
    clock.advance(minutes=5)
    for _ in range(5):
        login(client, username, "wrong")


def test_admin_sees_lock_fields_and_unlocks(app, user, admin, clock):
    attacker = app.test_client()
    _lock_permanently(attacker, clock)
    admin_client = app.test_client()
    headers = _csrf(admin_client, "anna.admin")

    details = admin_client.get(f"/api/users/{user.id}").get_json()
    assert details["isLocked"] is True and details["lockedAt"] == "2026-12-17T12:05:00Z"
    assert details["lockedUntil"] is None and details["roles"] == ["Author"]
    listed = {item["username"]: item for item in admin_client.get("/api/users").get_json()["items"]}
    assert listed["jan.kowalski"]["isLocked"] and not listed["anna.admin"]["isLocked"]

    response = admin_client.post(f"/api/users/{user.id}/unlock", headers=headers)

    assert response.status_code == 204
    assert login(attacker).status_code == 200
    assert admin_client.get(f"/api/users/{user.id}").get_json()["isLocked"] is False
    entry = db.session.scalar(select(AuditLog).where(AuditLog.action == "auth.account.unlocked"))
    assert entry.user_id == admin.id and entry.resource_id == user.id


def test_temporary_lock_fields(app, user, admin, clock):
    for _ in range(5):
        login(app.test_client(), password="wrong")
    admin_client = app.test_client()
    _csrf(admin_client, "anna.admin")

    details = admin_client.get(f"/api/users/{user.id}").get_json()

    assert details["isLocked"] is True and details["lockedUntil"] == "2026-12-17T12:05:00Z"
    assert details["lockedAt"] is None


def test_unlock_requires_users_edit(client, user, make_user, clock):
    make_user("ewa.viewer", roles=("Viewer",))
    headers = _csrf(client, "ewa.viewer")

    response = client.post(f"/api/users/{user.id}/unlock", headers=headers)

    assert response.status_code == 403 and _code(response) == "permission_denied"


def test_unlock_unknown_user_returns_404(client, admin):
    headers = _csrf(client, "anna.admin")

    response = client.post("/api/users/nope/unlock", headers=headers)

    assert response.status_code == 404 and _code(response) == "not_found"
    assert _code(client.get("/api/users/nope")) == "not_found"


def test_unlock_requires_session_and_csrf(client, user, admin):
    assert _code(client.post(f"/api/users/{user.id}/unlock")) == "not_authenticated"
    _csrf(client, "anna.admin")
    assert _code(client.post(f"/api/users/{user.id}/unlock")) == "csrf_failed"


# --- Password change -----------------------------------------------------------------------------


def _change(client, headers, current=TEST_PASSWORD, new=NEW_PASSWORD):
    return client.post(
        "/api/auth/password", json={"currentPassword": current, "newPassword": new}, headers=headers
    )


def test_password_change_revokes_all_sessions_and_issues_a_new_one(app, user, clock):
    other = app.test_client()
    _csrf(other)
    current = app.test_client()
    headers = _csrf(current)
    old_cookie = current.get_cookie("fluxis_session", path="/api").value

    response = _change(current, headers)

    assert response.status_code == 200
    body = response.get_json()
    assert set(body) == {"user", "permissions", "csrfToken", "sessionExpiresAt"}
    assert body["csrfToken"] != headers["X-CSRF-Token"]
    new_cookie = current.get_cookie("fluxis_session", path="/api").value
    assert new_cookie != old_cookie and new_cookie not in response.get_data(as_text=True)
    assert current.get("/api/auth/me").get_json()["csrfToken"] == body["csrfToken"]
    assert _code(other.get("/api/auth/me")) == "session_expired"
    stale = app.test_client()
    stale.set_cookie("fluxis_session", old_cookie, path="/api")
    assert _code(stale.get("/api/auth/me")) == "session_expired"
    # The old CSRF token no longer works with the new session.
    assert _code(current.post("/api/auth/logout", headers=headers)) == "csrf_failed"
    stored = db.session.get(User, user.id)
    assert stored.password_changed_at == clock.now
    assert password_service.verify_password(stored.password_hash, NEW_PASSWORD)
    assert login(app.test_client(), password=NEW_PASSWORD).status_code == 200
    assert _audit_count("auth.password.changed") == 1 and _audit_count("auth.session.revoked") == 1


def test_policy_error_does_not_count_as_failure(client, user):
    headers = _csrf(client)

    assert _change(client, headers, new="short").status_code == 422

    assert db.session.get(LoginLockout, "jan.kowalski", populate_existing=True).failed_count == 0


def test_wrong_current_password_is_422_and_counted(client, user, clock):
    headers = _csrf(client)

    response = _change(client, headers, current="wrong")

    assert response.status_code == 422
    assert response.get_json()["error"]["details"] == [
        {"field": "currentPassword", "message": "Current password is incorrect."}
    ]
    assert db.session.get(LoginLockout, "jan.kowalski").failed_count == 1
    for _ in range(4):
        _change(client, headers, current="wrong")
    locked = _change(client, headers)
    assert locked.status_code == 423 and _code(locked) == "account_temporarily_locked"


def test_new_password_policy(client, user):
    headers = _csrf(client)

    for new in ("short", "jan.kowalski-is-me!", TEST_PASSWORD):
        response = _change(client, headers, new=new)
        assert response.status_code == 422
        assert response.get_json()["error"]["details"][0]["field"] == "newPassword"


def test_password_change_body_validation_and_auth(client, user):
    assert _code(client.post("/api/auth/password", json={})) == "not_authenticated"
    headers = _csrf(client)
    assert _code(client.post("/api/auth/password", json={"currentPassword": "x"}, headers=headers)) == "validation_error"
    assert _code(client.post("/api/auth/password", json={"currentPassword": "x", "newPassword": "y"})) == "csrf_failed"
    assert db.session.scalar(select(func.count()).select_from(UserSession)) == 1


# --- Review fixes ---------------------------------------------------------------------------------


def test_dummy_hash_is_ready_at_startup_and_verified_for_unknown_user(app, client, clock, rbac, monkeypatch):
    from app.services import password_service as module

    dummy = app.extensions["fluxis.dummy_password_hash"]
    assert dummy.startswith("$argon2id$")
    verified = []
    real_verify = module.verify_password
    monkeypatch.setattr(module, "verify_password", lambda h, p: verified.append(h) or real_verify(h, p))

    assert login(client, "nie.istnieje", "whatever").status_code == 401

    assert verified == [dummy]


def test_audit_masks_usernames_that_may_be_passwords(client, user, clock):
    login(client, "Correct-Horse-Battery-42", "x")
    login(client, "nie.istnieje", "x")
    login(client, "jan.kowalski", "x")

    details = [json.loads(e.details)["username"] for e in db.session.scalars(
        select(AuditLog).where(AuditLog.action == "auth.login.failure").order_by(AuditLog.created_at))]
    attempts = set(db.session.scalars(select(LoginAttempt.username_normalized)))

    assert details[0].startswith("<invalid>") and len(details[0]) == len("<invalid>") + 12
    assert details[1:] == ["nie.istnieje", "jan.kowalski"]
    assert "correct-horse-battery-42" not in " ".join(details) + " ".join(attempts)
    # Same input -> same fingerprint (attempts can still be correlated).
    login(client, "Correct-Horse-Battery-42", "x")
    assert json.loads(db.session.scalars(select(AuditLog.details).order_by(AuditLog.created_at.desc())).first())[
        "username"
    ] == details[0]


def test_login_again_revokes_the_previous_session_of_this_browser(client, user):
    login(client)
    first = client.get_cookie("fluxis_session", path="/api").value

    login(client)

    other = client.application.test_client()
    other.set_cookie("fluxis_session", first, path="/api")
    assert _code(other.get("/api/auth/me")) == "session_expired"
    assert client.get("/api/auth/me").status_code == 200
    assert db.session.scalar(select(func.count()).select_from(UserSession).where(UserSession.revoked_at.is_(None))) == 1


def test_throttle_behind_two_proxies_counts_the_real_client_ip(tmp_path, monkeypatch):
    from app import create_app
    from app.utils.clock import CLOCK_EXTENSION
    from tests.conftest import FakeClock
    from datetime import datetime, timezone

    app = create_app("testing", {"DATABASE_URI": f"sqlite:///{tmp_path / 'p.db'}", "TRUSTED_PROXY_HOPS": 2})
    with app.app_context():
        db.create_all()
        app.extensions[CLOCK_EXTENSION] = FakeClock(datetime(2026, 12, 17, 12, 0, tzinfo=timezone.utc))
        client = app.test_client()

        def attempt(spoofed, real):
            # host proxy appends the real client, container nginx appends the host proxy
            return client.post(
                "/api/auth/login",
                json={"username": "jan.kowalski", "password": "wrong"},
                headers={"X-Forwarded-For": f"{spoofed}, {real}, 172.18.0.1"},
            )

        statuses = [attempt(f"10.0.0.{index}", "203.0.113.7").status_code for index in range(31)]
        other_client = attempt("10.0.0.1", "198.51.100.8")
        ips = set(db.session.scalars(select(LoginAttempt.ip_address)))
        db.session.remove()
        db.engine.dispose()

    assert statuses[:5] == [401] * 5 and statuses[-1] == 429
    assert other_client.status_code == 423  # not throttled (account locked by the attempts above)
    assert ips == {"203.0.113.7", "198.51.100.8"}


def test_throttle_retry_after_is_rounded_up(client, user, clock):
    for index in range(30):
        login(client, f"user.number{index}", "wrong")
    clock.advance(minutes=14, seconds=58, milliseconds=300)  # 1.7 s left

    assert login(client).headers["Retry-After"] == "2"
