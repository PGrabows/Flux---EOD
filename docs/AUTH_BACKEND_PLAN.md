# Fluxis EOD: Backend Authentication Implementation Plan (v2)

> Scope: backend login, sessions, logout, brute-force protection, account lockout, admin unlock, and the first deployment of the backend (with its database) to the VPS.
> Aligned with `docs/.ARCHITECTURE.md` (§4, §5, §7, §8), `docs/.AGENTS.md` and `docs/RBAC_Permissions_Matrix.md`. If this plan conflicts with them, they win; flag the conflict instead of silently deviating.
> The login form already exists in the frontend (`frontend/src/features/auth`). This plan defines the API contract it must use; the small frontend changes needed to match it are listed in §11 as a companion change.

## Changes from v1

| # | v1 | v2 | Why |
|---|---|---|---|
| 1 | Correct password during a lock returns 423, wrong returns 401; attempts during a lock are not counted | During a lock the response is the same for any password, and lock state is keyed by the normalized username, including usernames with no account | v1 let an attacker keep guessing during the lock and see a hit (423 vs 401), also during a permanent lock |
| 2 | "timezone-aware UTC timestamps" | `UtcDateTime` type decorator; one `utcnow()` helper | SQLite returns naive datetimes; comparing them with aware ones raises `TypeError` |
| 3 | `users.manage` permission; no role data | `users:edit` from the RBAC matrix; RBAC seed step; `require_permission` before the unlock step | `users.manage` does not exist; roles/permissions were never seeded, so `create-admin` and `/me` had nothing to use |
| 4 | nginx `proxy_pass http://backend:8000` | `http://backend:5000` | Port used by the Dockerfile and `nginx.conf` |
| 5 | Frontend out of scope | Contract matches the existing form (`remember`, 423/403 handling); companion frontend tasks listed | The form already sends `remember` and maps 401/423/429 |
| 6 | No deployment section | §9 VPS deployment: SQLite on its own volume, migrations on start, backups, TLS, CI deploy | Backend is not deployed yet; default DB path is not on a volume (data loss on rebuild) |
| 7 | `SESSION_COOKIE_*` env names | `AUTH_COOKIE_*` | `SESSION_COOKIE_*` are Flask's own config keys |
| 8 | `TRUSTED_PROXY_HOPS=1` | Depends on the proxy chain on the VPS (usually 2) | A host TLS proxy in front of the nginx container adds a hop |
| 9 | Tests with pytest | Add pytest, switch CI from `unittest` | pytest is not installed and CI runs `unittest` |
| 10 | — | Atomic counter updates, `busy_timeout`, Flask-Migrate init with `render_as_batch`, remove `flask init-db`, lazy Gemini client | Gaps found in the current code |

## 0. Decisions

Defaults below are what this plan implements. Confirm or change them before step 1.

| ID | Question | Default in this plan | Alternative |
|---|---|---|---|
| D1 | What to do with `remember` from the login form | Accept the field, ignore it for now (cookie is a session cookie, idle timeout 30 min). Frontend hides the checkbox until it means something | Implement "remember me" as a longer idle timeout (e.g. 7 days) + persistent cookie |
| D2 | Database on the VPS | SQLite file on a dedicated Docker volume, as `.ARCHITECTURE.md` §5 says. No database server to install | PostgreSQL container: needs approval (new dependency `psycopg`, extra service, more RAM on the VPS) |
| D3 | Response while an account is locked | Same response for any password (see §4, "Login decision order") | v1 behaviour (rejected: leaks the password) |
| D4 | Who may unlock | Users with `users:edit` (SysAdmin only per RBAC matrix) | A dedicated `users:unlock` key added to the matrix |
| D5 | How the backend reaches the VPS | GitHub Actions over SSH: `git pull` + `docker compose up -d --build` on the VPS | Build images in CI and push to a registry (GHCR): more setup |

## 1. Before you start (for coding agents)

1. Current state (checked on `backend/loggingSession`, Dec 2026):
   - `User`, `Role`, `Permission`, `UserRole`, `RolePermission`, `AuditLog` models exist (`app/models/user.py`, `app/models/workflow.py`). IDs are `String(36)` with `str(uuid4())`; keep that convention.
   - `backend/migrations/` is **empty** (Flask-Migrate was never initialised) and no database exists anywhere. The first migration creates the whole schema; no data migration is needed.
   - `run.py` has `flask init-db` (`db.create_all()`). Remove it: schema changes go through migrations only.
   - `AuthService` is all TODOs; `routes/auth.py` returns a `token` in JSON; `routes/users.py` has no authentication.
   - `routes/ocr.py` creates `OcrService()` at import time, which builds a Gemini client; the app must start without `GEMINI_API_KEY` (create the client lazily).
   - There is no OpenAPI file yet; this plan creates `backend/openapi.yaml`.
   - CI (`.github/workflows/ci.yml`) runs `python -m unittest`; pytest is not in `requirements.txt`.
2. Dependencies: only what the stack lists (Flask, Flask-SQLAlchemy, Flask-Migrate, Pydantic, argon2-cffi, python-dotenv) plus `pytest` (test-only, listed in `.ARCHITECTURE.md` §4). **Do not add** Flask-Login, Flask-Limiter, Flask-WTF, Redis, JWT libraries or a PostgreSQL driver (see D2).
3. Implement in the order of §12, one reviewable PR per step, each with passing tests. Keep PRs small and independent (see sprint 4 retro on chained PRs).
4. Never reset or drop a database; all schema changes go through reviewed Flask-Migrate migrations.

## 2. Agreed decisions

| Topic | Decision |
|---|---|
| Login identifier | Username `firstname.lastname` (e.g. `jan.kowalski`). No login by email. |
| Session model | Server-side sessions in `user_sessions`; the browser holds only an opaque random token in a cookie. |
| Session lifetime | Idle timeout 30 minutes (sliding). No absolute timeout for now. `remember` ignored (D1). |
| Cookie | Name `fluxis_session`, `HttpOnly`, `Secure` (except local HTTP dev), `SameSite=Lax`, `Path=/api`, no `Max-Age` (session cookie). No tokens in localStorage/sessionStorage or in JSON responses. |
| CSRF | Synchronizer token stored on the session row, sent in `X-CSRF-Token`; plus `Origin` check. |
| Password hashing | Argon2id via `argon2-cffi` `PasswordHasher`. |
| Brute-force protection | DB-backed counters per username and per IP + nginx `limit_req` on the login endpoint. |
| Account lockout | 5 failures → 5-minute temporary lock; 5 further failures after it → permanent lock until an admin unlocks. Keyed by normalized username (§3.5). |
| CORS | Not enabled (`CORS_ORIGINS` empty). Same origin via nginx in production and the Vite `/api` proxy in development. The existing optional Flask-CORS setup stays as is. |
| Database | SQLite (D2), WAL mode, on a dedicated volume in production. |
| Deferred | See §14. |

### 2.1 Username format

- Stored normalized: `strip()` + `lower()`.
- Validated **on user creation/rename only**, never on login (login must not reveal format rules):
  `^[a-z]+(?:-[a-z]+)*\.[a-z]+(?:-[a-z]+)*[0-9]*$`
  - allows double-barrelled names (`anna.nowak-kowalska`) and a numeric suffix for duplicates (`jan.kowalski2`);
  - ASCII only: Polish diacritics are transliterated when the account is created (`łukasz.żak` → `lukasz.zak`). Provide `transliterate_username()` in `app/utils/usernames.py` and test it.
- Unique constraint on the normalized column. Max length 64.

## 3. Data model

### 3.1 Conventions

- IDs: `db.String(36)`, default `str(uuid4())` (existing convention).
- Timestamps: a `UtcDateTime` `TypeDecorator` in `app/models/types.py`:
  - on write: require an aware datetime, convert to UTC, store naive;
  - on read: attach `timezone.utc`.
  Use it for **all** datetime columns, existing models included (the first migration creates everything, so there is no data to convert).
- One clock: `app/utils/clock.py` with `utcnow()`; services take the clock as a dependency so tests can control time. Never call `datetime.now()` / `datetime.utcnow()` directly in services.

### 3.2 `User` (extend the existing model)

| Column | Type | Notes |
|---|---|---|
| `id` | String(36) | PK |
| `username` | String(64) | unique, normalized, indexed (was String(100)) |
| `display_name` | String(255) | new, e.g. "Jan Kowalski" |
| `email` | String(255), **nullable**, unique | informational only, not used for login (was NOT NULL) |
| `password_hash` | String(255), **nullable** | null for future LDAP users (was NOT NULL) |
| `auth_source` | String(16) | `local` \| `ldap`, default `local`, check constraint |
| `is_active` | Boolean, NOT NULL | default true |
| `last_login_at` | UtcDateTime, nullable | |
| `password_changed_at` | UtcDateTime, nullable | |
| `created_at`, `updated_at` | UtcDateTime | |

Lock state is **not** stored on `User` (see `LoginLockout`). The user API reads it by username.

Also: add `ondelete="CASCADE"` and indexes to `UserRole.user_id` / `role_id` and `RolePermission` FKs, and a unique constraint on `(user_id, role_id)` and `(role_id, permission_id)`.

### 3.3 `UserSession` (`user_sessions`)

| Column | Type | Notes |
|---|---|---|
| `id` | String(36) | PK |
| `user_id` | String(36) | FK → `users.id`, `ON DELETE CASCADE`, indexed |
| `token_hash` | String(64) | SHA-256 hex of the cookie token, unique. The raw token is never stored. |
| `csrf_token` | String(64) | random, per session |
| `created_at` | UtcDateTime | |
| `last_seen_at` | UtcDateTime | |
| `idle_expires_at` | UtcDateTime | indexed |
| `revoked_at` | UtcDateTime, nullable | |
| `ip_address` | String(45), nullable | |
| `user_agent` | String(255), nullable | truncated |

### 3.4 `LoginAttempt` (`login_attempts`)

| Column | Type | Notes |
|---|---|---|
| `id` | String(36) | PK |
| `username_normalized` | String(64) | indexed; may not match an existing user (truncated to 64) |
| `ip_address` | String(45) | indexed |
| `succeeded` | Boolean | |
| `created_at` | UtcDateTime | indexed |

Composite index `(ip_address, created_at)` for the per-IP window.

### 3.5 `LoginLockout` (`login_lockouts`)

One row per normalized username that has failed at least once, **whether or not a user with that name exists**. This makes the lockout behave identically for real and non-existent accounts, so lock responses cannot be used to enumerate usernames.

| Column | Type | Notes |
|---|---|---|
| `username_normalized` | String(64) | PK |
| `failed_count` | Integer | failures in the current stage |
| `stage` | Integer | 0 = none yet, 1 = temporary lock already applied once |
| `locked_until` | UtcDateTime, nullable | end of the temporary lock |
| `permanently_locked_at` | UtcDateTime, nullable | set = permanent lock, cleared only by an admin |
| `updated_at` | UtcDateTime | |

When an admin renames a user, move the lockout row to the new username in the same transaction.

### 3.6 `AuditLog` (existing)

Existing columns: `user_id` (nullable), `action`, `resource_type`, `resource_id`, `details` (Text, JSON-encoded), `ip_address`, `created_at`. Add `actor` (String(64), nullable) for non-user actors such as `cli`.

Events: `auth.login.success`, `auth.login.failure`, `auth.logout`, `auth.lockout.temporary`, `auth.lockout.permanent`, `auth.account.unlocked`, `auth.password.changed`, `auth.session.revoked`, `auth.admin.created`.
Never store passwords, password hashes, session tokens, CSRF tokens or cookies in audit entries or logs.

### 3.7 SQLite settings

On engine `connect` (in `extensions.py`, only for the `sqlite` dialect): `PRAGMA journal_mode=WAL;`, `PRAGMA foreign_keys=ON;`, `PRAGMA busy_timeout=5000;`. Backend workers (gunicorn, 2 workers) and later the OCR worker share the file and sessions write often.

### 3.8 Flask-Migrate

- `flask db init` (first time), with `render_as_batch=True` in `migrations/env.py` (SQLite cannot `ALTER` most things without batch mode).
- One initial migration for the whole current schema + the new tables; review it by hand.
- Data migration (or idempotent CLI, see §7) seeds roles and permissions.

## 4. Services (`app/services/`)

### `password_service.py`
- `hash_password(plain)`, `verify_password(hash, plain) -> bool`, `needs_rehash(hash)`.
- On successful login, rehash if parameters changed.
- **Dummy hash**: when the username does not exist (or has no local password), verify against a precomputed dummy hash so timing does not reveal whether the account exists.
- Reject passwords longer than 1024 characters before hashing.
- Policy (when setting/changing): minimum 12 characters, must differ from the current one, must not contain the username or its parts (`jan`, `kowalski`).

### `auth_providers/`
- `AuthProvider` protocol: `authenticate(user, password) -> bool`.
- `LocalPasswordProvider` now; `LdapProvider` in phase 6. Selected by `User.auth_source`.

### `session_service.py`
- `create_session(user, ip, user_agent) -> (raw_token, session)`: `secrets.token_urlsafe(32)` for token and CSRF token; store only `sha256(token)`. Always a new session on login (session fixation).
- `resolve_session(raw_token) -> UserSession | None`: reject missing, revoked or idle-expired sessions and sessions whose user is inactive or permanently locked. Slide `idle_expires_at = now + 30 min`, writing **at most once per 60 s** per session.
- `revoke_session(session)`, `revoke_all_for_user(user_id, except_session_id=None)`: on logout, password change, deactivation, permanent lock and role changes.
- `purge_expired(now)`: deletes expired/revoked sessions, `LoginAttempt` rows older than 30 days and `LoginLockout` rows with no lock and no update for 30 days.

### `throttle_service.py`
- Per IP: ≥ 30 failed attempts in the last 15 minutes → **429** `too_many_requests` with `Retry-After`, without verifying the password. (30 instead of 20: many employees share one office NAT address.)
- Records every attempt in `LoginAttempt`.

### `lockout_service.py` (state machine, keyed by normalized username)

```
                 5 failures                     lock expires
 [OK, stage 0] ─────────────► [TEMP LOCK 5 min] ─────────────► [OK, stage 1]
       ▲                                                            │
       │ successful login (resets count and stage)                  │ 5 failures
       │                                                            ▼
       └──────────── admin unlock ◄──────────────────────── [PERMANENT LOCK]
```

Rules:
- A failed login while **not** locked increments `failed_count` with an atomic `UPDATE ... SET failed_count = failed_count + 1` (two gunicorn workers; read-modify-write would lose updates). Insert the row with `INSERT ... ON CONFLICT DO NOTHING` first.
- Stage 0, count reaches 5 → `locked_until = now + 5 min`, `stage = 1`, `failed_count = 0`; audit `auth.lockout.temporary`.
- Stage 1, count reaches 5 → `permanently_locked_at = now`, `locked_until = None`; if a user exists, revoke all their sessions; audit `auth.lockout.permanent`.
- Successful login → `failed_count = 0`, `stage = 0`, `locked_until = None`.
- Attempts made while locked are rejected **before** password verification and are not counted (they cannot help an attacker, see below).
- Admin unlock → delete the row (or reset all fields); audit `auth.account.unlocked` with the acting admin.

### Login decision order (`auth_service.login`)

1. Validate the body (422 on invalid shape; username normalized).
2. Per-IP throttle exceeded → `429 too_many_requests` + `Retry-After`. Record attempt.
3. Lockout row for the username:
   - permanent lock → `423 account_locked` (no `Retry-After`), **for any password and for non-existent usernames alike**. Record attempt.
   - temporary lock active → `423 account_temporarily_locked` + `Retry-After` (seconds left), for any password. Record attempt.
4. Look up the user; verify the password (dummy hash if no user / no local password).
5. Wrong password or unknown user → `401 invalid_credentials`; count the failure (lockout rules above); record attempt. If this failure triggered a lock, still return `401` for this request.
6. Correct password but user inactive → `403 account_inactive`. Not counted as a failure.
7. Success → reset lockout, create session, set cookie, `last_login_at = now`, rehash if needed, audit.

Why this is safe: while locked, no password is checked, so lock time cannot be used for guessing; the lock response is the same for every password and for non-existent usernames, so it reveals neither the password nor whether the account exists. `403 account_inactive` is only returned after a correct password, so it reveals nothing to someone without the password.

> **Known risk:** `firstname.lastname` usernames are easy to guess, so an attacker can push a known user into permanent lock (denial of service). Mitigations: per-IP throttling, nginx rate limiting, the 5-minute gap between stages, audit for every lock, one-click admin unlock, and the `flask auth unlock` CLI. Admins should be alerted (notifications module, later) on permanent locks.

### `auth_service.py`
Use cases: `login(username, password, ip, ua)`, `logout(session)`, `get_current_user_context(user)` (user, roles, permission keys), `change_password(user, session, current, new)`, `unlock_account(actor, user_id)`. Writes audit entries. No HTTP code.

`change_password`: a wrong `currentPassword` returns `422 validation_error` on the `currentPassword` field and counts as a failure in the lockout for that username (a stolen session must not allow unlimited guessing).

### `authorization_service.py`
- `require_permission(user, key)` raises domain `PermissionDenied`. Called **inside services** (`.ARCHITECTURE.md` §4).
- Permission keys are the ones in `docs/RBAC_Permissions_Matrix.md` ("Recommended Permission Keys"), stored in `Permission.name`. Unlock requires `users:edit` (D4).

## 5. HTTP layer

### Middleware (`app/security/`)
- `ProxyFix(x_for=TRUSTED_PROXY_HOPS, x_proto=TRUSTED_PROXY_HOPS)` when `TRUSTED_PROXY_HOPS > 0`.
- `before_request`: read the cookie → `resolve_session` → `g.current_user`, `g.current_session` (or `None`), and remember whether a cookie was sent (for `session_expired` vs `not_authenticated`).
- CSRF for `POST`, `PUT`, `PATCH`, `DELETE` on authenticated requests: `X-CSRF-Token` must equal `g.current_session.csrf_token` (`hmac.compare_digest`), else `403 csrf_failed`. `/api/auth/login` is exempt from the token, but its `Origin` header, when present, must be in `ALLOWED_ORIGINS`, else `403 csrf_failed`.
- `@login_required`: authentication only (401). Authorization stays in services. Apply it to the existing `users` routes too.
- `Cache-Control: no-store` on all `/api/auth/*` responses.
- Central error handler mapping domain errors and Pydantic `ValidationError` to the common format; 404/405/500 in the same format.

### Error format

```json
{ "error": { "code": "invalid_credentials", "message": "Invalid username or password.", "details": null } }
```

`details` is used only by `validation_error` (list of `{ field, message }`).

Codes: `invalid_credentials` (401), `session_expired` (401, cookie sent but session expired/revoked), `not_authenticated` (401, no cookie), `csrf_failed` (403), `account_inactive` (403), `permission_denied` (403), `not_found` (404), `account_temporarily_locked` (423 + `Retry-After`), `account_locked` (423), `too_many_requests` (429 + `Retry-After`), `validation_error` (422).

### Endpoints

| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | `/api/auth/login` | none (Origin check) | `{ "username", "password", "remember"? }` | 200, sets cookie, `{ user, permissions, csrfToken, sessionExpiresAt }` | 401, 403, 422, 423, 429 |
| POST | `/api/auth/logout` | session + CSRF | none | 204, revokes session, clears cookie | 401 |
| GET | `/api/auth/me` | session | none | 200, same body as login | 401 `not_authenticated` / `session_expired` |
| POST | `/api/auth/password` | session + CSRF | `{ "currentPassword", "newPassword" }` | 204, revokes all other sessions | 401, 403, 422, 423 |
| POST | `/api/users/{id}/unlock` | session + CSRF + `users:edit` | none | 204 | 401, 403, 404 |

Notes:
- `user` = `{ id, username, displayName, email, roles: string[] }`; `permissions` = permission keys; `sessionExpiresAt` = ISO 8601 UTC.
- No token is ever returned in a body (the current `{ "token": ... }` response goes away).
- `/api/auth/me` is the SPA bootstrap call and how it gets the CSRF token after a reload.
- Logout clears the cookie with `Max-Age=0` and the same attributes. Logout with an already expired session still clears the cookie (and returns 401).
- `GET /api/users`, `GET /api/users/{id}` expose `isLocked`, `lockedAt`, `lockedUntil` (from `LoginLockout`), and require `users:view`.

### Pydantic schemas (`schemas/auth.py`)
`LoginRequest` (username 1–64 after strip, password 1–1024, `remember: bool = False`, unknown fields ignored), `ChangePasswordRequest`, `CurrentUserResponse`, `ErrorResponse`. Responses use camelCase aliases (the frontend uses camelCase). Move the old `LoginSchema` / `CreateUserSchema` out of `document_schema.py`.

### OpenAPI
Create `backend/openapi.yaml` (OpenAPI 3.1, hand-written, no generator dependency) with the endpoints above, the cookie security scheme, the `X-CSRF-Token` header, the error schema and the `Retry-After` header. Add a test that loads it and checks every auth route is described.

## 6. Configuration (`config.py`, `backend/.env.example`)

Validated at startup with a Pydantic settings model; the app refuses to start with missing or invalid values (`SECRET_KEY` ≥ 32 bytes outside tests). `GEMINI_API_KEY` stays **optional** (the app must start without it).

```dotenv
SECRET_KEY=                         # python -c "import secrets; print(secrets.token_hex(32))"
DATABASE_URI=sqlite:////app/data/fluxis.db   # production; dev default: sqlite:///fluxis.db
AUTH_COOKIE_NAME=fluxis_session
AUTH_COOKIE_SECURE=true             # false only for local HTTP development
SESSION_IDLE_TIMEOUT_MINUTES=30
SESSION_TOUCH_INTERVAL_SECONDS=60
LOGIN_MAX_FAILURES_PER_STAGE=5
LOGIN_TEMPORARY_LOCK_MINUTES=5
LOGIN_MAX_FAILURES_PER_IP=30
LOGIN_IP_WINDOW_MINUTES=15
ALLOWED_ORIGINS=https://fluxis.example.com   # comma-separated; dev: http://localhost:5173
TRUSTED_PROXY_HOPS=2                # number of proxies in front of gunicorn; 0 in local dev
```

Notes:
- In development the Vite proxy forwards the browser's `Origin` unchanged (`http://localhost:5173`), so dev uses `ALLOWED_ORIGINS=http://localhost:5173`.
- `TRUSTED_PROXY_HOPS` must equal the real number of proxies (§9.3). Too high lets clients spoof their IP via `X-Forwarded-For`.
- `TestConfig`: low Argon2 parameters, `AUTH_COOKIE_SECURE=false`, temporary SQLite file per test (not `:memory:`, which does not work well with several connections), controllable clock.
- Keep the root `.env.example` and `backend/.env.example` in sync, or remove the root one (compose reads `backend/.env`).

## 7. CLI commands (`flask auth ...`, `flask ops ...`)

- `flask auth seed-rbac`: idempotent; creates the roles and permission keys from `RBAC_Permissions_Matrix.md` and their role–permission links. Safe to run on every deploy.
- `flask auth create-admin --username jan.kowalski --display-name "Jan Kowalski"`: prompts for the password with `getpass` (never via argument or `.env`), validates username and policy, assigns `SysAdmin`, audits `auth.admin.created`. Refuses if the username exists.
- `flask auth unlock --username jan.kowalski`: emergency unlock; audit actor `cli`.
- `flask auth purge-sessions`: see `purge_expired`. Run daily.
- `flask ops backup-db --out /app/backups`: online backup with Python's `sqlite3` `Connection.backup()` (safe while the app runs; the slim image has no `sqlite3` CLI), keeps the last 14 files.

## 8. Reverse proxy (`infrastructure/nginx/nginx.conf`)

The file is copied to `conf.d/default.conf`, which nginx includes inside `http {}`, so `limit_req_zone` may sit at the top of it.

```nginx
limit_req_zone $binary_remote_addr zone=fluxis_login:10m rate=10r/m;

server {
    # ...
    location = /api/auth/login {
        limit_req zone=fluxis_login burst=10 nodelay;
        limit_req_status 429;
        proxy_pass http://backend:5000;
        include /etc/nginx/snippets/fluxis-proxy.conf;
    }

    location /api/ {
        proxy_pass http://backend:5000;
        include /etc/nginx/snippets/fluxis-proxy.conf;
    }
}
```

Behind a host TLS proxy, the container nginx sees the host proxy's address in `$binary_remote_addr`, which would rate-limit everyone together. Then:
- use `set_real_ip_from <host proxy address>; real_ip_header X-Forwarded-For;` so `$binary_remote_addr` is the client again, and
- pass the scheme through instead of overwriting it: `proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;` (otherwise the backend sees `http` and `Secure` cookies/redirects break).

## 9. Deployment to the VPS (new)

The VPS currently gets only a static demo build over SCP (`deploy.yml`). No backend and no database run there. With D2 there is **no database server to install**: the database is a SQLite file on a Docker volume, created by the migrations on first start.

### 9.1 Check on the VPS first (record the answers in the PR)
- OS, free RAM/disk, Docker Engine + Compose plugin installed or not.
- What serves the current demo (host nginx/Apache/Caddy?), the domain, and whether TLS is already set up.
- Which ports are free; whether a firewall (ufw) is active.

### 9.2 Compose changes (`compose.yaml`)
- Backend:
  - volumes: `backend-db:/app/data` (database), `backend-storage:/app/storage` (uploads), `backend-backups:/app/backups`;
  - `command`: an entrypoint script `infrastructure/scripts/backend-entrypoint.sh` that runs `flask db upgrade`, `flask auth seed-rbac`, then `exec gunicorn ...`;
  - `healthcheck` on `/api/health`; `restart: unless-stopped`; memory limit (e.g. 512 MB);
  - run as a non-root user in the Dockerfile; `/app/data` owned by that user.
- Frontend/nginx: publish only on localhost if a host proxy terminates TLS: `"127.0.0.1:8080:80"`; healthcheck; `depends_on: backend: condition: service_healthy`.
- `docker compose config` must stay valid.

### 9.3 TLS and proxy chain
- Preferred: the existing host web server (or Caddy) terminates TLS and proxies to `127.0.0.1:8080`. Proxy chain = host proxy → container nginx → gunicorn, so `TRUSTED_PROXY_HOPS=2` and the `real_ip` settings in §8.
- `AUTH_COOKIE_SECURE=true` requires HTTPS; do not deploy auth over plain HTTP.

### 9.4 Secrets
- `backend/.env` is created on the VPS by hand (or from GitHub secrets in the deploy job), mode `600`, never committed.

### 9.5 CI deploy (`deploy.yml`)
- Add a backend test job to the deploy pipeline (same as CI).
- New job on push to `main`: SSH to the VPS (`appleboy/ssh-action`, same secrets as the SCP steps), `git pull` in the deploy directory, `docker compose up -d --build`, then `docker compose ps` and a health check.
- Extend `verify-deployment`: `GET /api/health` → 200, and `GET /api/auth/me` without a cookie → 401 `not_authenticated`.
- Decide whether the static demo (`/app/` with `VITE_AUTH_BYPASS`) keeps running next to it; it must not share the auth cookie path.

### 9.6 First start (manual, once)
1. `docker compose up -d --build`
2. `docker compose exec backend flask auth create-admin --username ... --display-name "..."`
3. Log in through the UI; check the audit entry.

### 9.7 Backup and restore
- Cron on the VPS (daily): `docker compose exec -T backend flask ops backup-db --out /app/backups` and `flask auth purge-sessions`.
- Copy backups off the VPS. Since the documents module: database and files daily, `infrastructure/README.md` §7.
- Restore procedure documented in `infrastructure/README.md`: stop backend, replace `/app/data/fluxis.db` from a backup, delete `-wal`/`-shm` files, start backend. Test the restore once.

## 10. Logging and audit rules

- Log auth events with user id, normalized username, IP and outcome; never passwords, tokens, CSRF tokens or cookies.
- Do not log request bodies for `/api/auth/*`.
- Failed logins for non-existent usernames are logged as `auth.login.failure` with the normalized, truncated username.

## 11. Companion frontend change (separate small PR, after step 7)

- `auth.ts`: `LoginResponse` = `{ user, permissions, csrfToken, sessionExpiresAt }`; send `X-CSRF-Token` on state-changing requests.
- `toLoginError`: `423` with `account_locked` → "Konto zablokowane – skontaktuj się z administratorem" (no countdown); `423 account_temporarily_locked` and `429` → countdown from `Retry-After`; `403 account_inactive` → "Konto nieaktywne" (today it shows "server unavailable").
- Hide the "Zapamiętaj mnie" checkbox while D1 = ignore.
- `GET /api/auth/me` bootstrap, route guard, session-expiry handling.
- Remove `VITE_AUTH_BYPASS` everywhere listed in `backend/AUTH_TODO.md` §4. Then delete `backend/AUTH_TODO.md`.

## 12. Tests (pytest + Flask test client)

### Unit
- Password hashing, verification, rehash detection, length limit, policy.
- Username normalization, format validation, transliteration (`łukasz.żak` → `lukasz.zak`, `anna.nowak-kowalska`, `jan.kowalski2`; rejected: `jan`, `jan.kowalski@x`, `.kowalski`).
- `UtcDateTime` round trip (aware in → aware UTC out; naive in → error).
- Idle expiry and the 60-second touch interval (controllable clock).
- Lockout state machine: every transition, "attempts during a lock are not counted", "success resets the stage", non-existent usernames lock the same way, concurrent failures are not lost (two connections).
- Per-IP throttling window boundaries.

### Integration
- Successful login sets a cookie with `HttpOnly`, `Secure` (when configured), `SameSite=Lax`, `Path=/api`, no `Max-Age`; body has a CSRF token and no session token.
- `remember: true` is accepted.
- Wrong password and unknown username return an **identical** `401 invalid_credentials` (body and headers).
- 5 failures → any password (correct or wrong) returns `423 account_temporarily_locked` with `Retry-After`; same for a non-existent username after 5 failures; after 5 minutes the correct password works.
- 5 failures, wait out the lock, 5 more → any password returns `423 account_locked`; existing sessions of that user are revoked.
- Admin unlock via `POST /api/users/{id}/unlock` restores login; a user without `users:edit` gets 403; audit entry exists.
- Inactive account with the correct password → `403 account_inactive`; with a wrong password → `401`.
- 31st failed attempt from one IP → `429` with `Retry-After`; `X-Forwarded-For` is ignored when `TRUSTED_PROXY_HOPS=0`.
- Login with a foreign `Origin` → `403 csrf_failed`.
- `/api/auth/me` without a cookie → `401 not_authenticated`; with an expired session → `401 session_expired`.
- State-changing request without / with a wrong `X-CSRF-Token` → `403 csrf_failed`.
- Logout revokes the session; reusing the old cookie → 401.
- Password change: wrong current password → 422 and counted; success revokes other sessions, keeps the current one.
- Each login issues a new token (session fixation).
- `/api/users` routes require a session.
- Audit entries exist for all events in §3.6 and contain no secrets (grep for the test password and token in all audit rows and captured logs).
- CLI: `seed-rbac` (idempotent), `create-admin`, `unlock`, `purge-sessions`, `backup-db` work and are audited where applicable.
- The app starts without `GEMINI_API_KEY`.
- Migrations: `flask db upgrade` on an empty file produces the same schema as the models (`flask db check` reports no changes).

## 13. Implementation order

Each step is a separate PR ending with a green `cd backend && python -m pytest`.

1. **Test tooling**: add `pytest`, port `test_health.py`/`test_ocr_service.py`, switch the CI backend job to `python -m pytest`; lazy Gemini client so the app starts without the key.
2. **Foundation**: config fields + startup validation, `ProxyFix`, SQLite pragmas, `UtcDateTime`, `utcnow()`, common error format and handler.
3. **Models + initial migration**: `flask db init` with `render_as_batch`, extend `User`, add `UserSession`, `LoginAttempt`, `LoginLockout`, `AuditLog.actor`, FK/index fixes; review the migration; remove `flask init-db`.
4. **RBAC seed + authorization**: `flask auth seed-rbac`, `authorization_service.require_permission`.
5. **Passwords + local provider + username helpers**; `flask auth create-admin`.
6. **Sessions**: `session_service`, `before_request` loader, `@login_required` (also on `/api/users`).
7. **Endpoints**: `login`, `logout`, `me` with Pydantic schemas and `openapi.yaml`. → frontend companion PR (§11) can start.
8. **CSRF + per-IP throttling** + nginx `limit_req`.
9. **Lockout state machine**, admin unlock endpoint, `flask auth unlock`, lock fields in user responses.
10. **Password change** with session revocation.
11. **Audit + cleanup**: audit for all events, `flask auth purge-sessions`, `flask ops backup-db`.
12. **Deployment** (§9): compose, entrypoint, Dockerfile user, TLS/proxy settings, deploy job, backup cron, first admin. Can be prepared in parallel from step 3 (it needs only migrations and `/api/health`), but goes live with auth only after step 11.

## 14. Definition of done

- All steps in §13 implemented; tests in §12 pass in CI.
- `backend/.env.example`, `backend/openapi.yaml` and `infrastructure/README.md` (deploy, backup, restore) updated.
- No secrets in code, logs, audit entries or committed files.
- `docker compose config` valid; nginx config updated for the login rate limit.
- Backend running on the VPS behind HTTPS: `verify-deployment` checks `/api/health` and `/api/auth/me` (401) on the public URL. Do not claim it works on the VPS unless this was checked.
- Report: changed files, implemented functionality, remaining limitations (§15).

## 15. Deferred (not part of this plan)

- Listing and revoking individual sessions / "log out everywhere" UI.
- Absolute session timeout; "remember me" (D1).
- LDAPS provider (`LdapProvider`, phase 6).
- Admin notification on permanent lock (notifications module).
- PostgreSQL (D2) — only with explicit approval.

## 16. Implementation notes (deviations decided during implementation, Dec 2026)

These override the sections above where they differ.

- **Default deny (§5):** every endpoint except `health.*`, `auth.login`, `auth.logout` requires a session (401 `not_authenticated`), including `documents`, `ocr`, `workflow`. Order in the request hook: routing (404/405) → authentication → CSRF. Documents/OCR/workflow still have no permission or ownership checks (their own phases).
- **Origin check (§5):** applied to all state-changing methods, not only login.
- **Throttling (§4):** attempts rejected with 429 are written to the audit log but **not** to `login_attempts` (otherwise a client honouring `Retry-After` would extend its own block). Attempts rejected by lockout or as inactive are recorded.
- **Lockout race (§4):** an attempt slot is reserved atomically **before** password verification (`UPDATE … WHERE failed_count < N`; no slot → 423). Success resets the counter only if no lock was applied meanwhile, otherwise 423 and no session.
- **Audit (§3.6, §10):** a login string that does not match the username format and is not an existing user is stored as `<invalid>` + 12 hex chars of `HMAC(SECRET_KEY, value)` (a mistyped password must not land in the audit). Extra events: `auth.password.change_failed`, `user.created`, `user.updated`, `user.role.assigned`. The `fluxis.*` loggers log at INFO outside tests.
- **Sessions:** a new login revokes the previous valid session sent by the same browser. `POST /api/auth/password` revokes **all** sessions, creates a new one and returns **200** with the login body (new cookie and `csrfToken`) instead of 204.
- **Configuration (§6):** `SECRET_KEY` and `ALLOWED_ORIGINS` are required outside tests, also with `FLASK_DEBUG`. `SECRET_KEY` is currently used only for the audit HMAC. `TESTING` is never read from the environment. Startup fails if an `https://` origin is configured with `AUTH_COOKIE_SECURE=false`. Test config is the `TEST_CONFIG` dict.
- **RBAC (§7):** role codes have no spaces (`TeamCoordinator`). `seed-rbac` only adds; removing a permission needs a data migration. SysAdmin has no `erp:*` keys (as in the matrix). Use `flask auth create-user … --role <code>` and `flask auth assign-role` to create ERP users. Role assignment and deactivation revoke the user's sessions; deactivation requires `users:delete`.
- **Users API (§5):** `GET /api/users` returns `{items, total, limit, offset}` (with or without trailing slash); `POST`, `PUT`, `POST /{id}/roles` (`{"role": "<code>"}`) are implemented in `user_service`.
- **Documents:** `PUT` accepts only the fields of `DocumentUpdateSchema`; uploads are stored as `<uuid4>.<ext>`, `uploaded_by` is the session user, the file is removed if the insert fails.
- **nginx (§8):** the v2 text about passing `$http_x_forwarded_proto` is wrong for `x_proto=2`. nginx sends the chain `"<host proxy proto>, $scheme"`. `real_ip` trusts only the pinned compose gateway (`172.30.0.1`); `NGINX_TRUST_HOST_PROXY=false` disables it for local runs (`TRUSTED_PROXY_HOPS=1`). The host proxy must overwrite `X-Forwarded-For`. nginx returns 429 as API JSON with `Retry-After: 60`, limits the login body to 8k and adds security headers (CSP with a hash for the inline theme script).
- **Deployment (§9):** backend deploy is gated by the Actions variable `BACKEND_DEPLOY_ENABLED` and needs secrets `SERVER_DEPLOY_DIR`, `SERVER_SSH_FINGERPRINT` (optional `APP_SERVER_URL`). Frontend nginx runs unprivileged on container port 8080; both containers are `read_only`. See `infrastructure/README.md`.
- **Frontend (§11):** session state lives in a Pinia store (the route guard needs it synchronously); the CSRF token is kept only in the HTTP client's memory. `remember` is not sent. The static demo uses an in-memory mock session only when `VITE_DEMO_MODE=true`; `VITE_AUTH_BYPASS` is gone.
- **Open decision:** permanent lock remains as planned (pentest S3 suggests escalating temporary locks and a per-IP limit on distinct usernames instead).
