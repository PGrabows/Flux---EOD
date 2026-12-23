#!/bin/sh
# Punkt wejścia kontenera backendu (infrastructure/docker/backend/Dockerfile).
# Kolejność: migracje schematu -> idempotentny seed ról i uprawnień -> seed typów i statusów dokumentów -> gunicorn.
# Jeśli którykolwiek krok się nie powiedzie, kontener kończy pracę (restart policy ponowi start),
# a gunicorn nie wystartuje na niezmigrowanej bazie.
set -eu

export FLASK_APP="${FLASK_APP:-run.py}"

echo "[entrypoint] flask db upgrade"
flask db upgrade

echo "[entrypoint] flask auth seed-rbac"
flask auth seed-rbac

echo "[entrypoint] flask documents seed"
flask documents seed

echo "[entrypoint] starting gunicorn"
exec gunicorn \
    --bind 0.0.0.0:5000 \
    --workers "${GUNICORN_WORKERS:-2}" \
    --timeout "${GUNICORN_TIMEOUT:-60}" \
    --access-logfile - \
    --error-logfile - \
    run:app
