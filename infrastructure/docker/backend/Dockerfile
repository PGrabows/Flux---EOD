# Kontekst builda: katalog główny repozytorium
#   docker build -f infrastructure/docker/backend/Dockerfile .
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    FLASK_APP=run.py

WORKDIR /app

# Użytkownik bez uprawnień roota (stałe UID/GID ułatwiają chown wolumenów na hoście).
RUN groupadd --system --gid 10001 fluxis \
    && useradd --system --uid 10001 --gid fluxis --no-create-home --shell /usr/sbin/nologin fluxis

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ .
COPY --chmod=755 infrastructure/scripts/backend-entrypoint.sh /usr/local/bin/backend-entrypoint.sh

# Katalogi montowane jako wolumeny: baza (data), pliki (storage), kopie zapasowe (backups).
# Nowy, pusty wolumen nazwany przejmuje właściciela z obrazu, więc proces bez roota może do nich pisać.
RUN mkdir -p /app/data /app/storage/uploads /app/backups \
    && chown -R fluxis:fluxis /app/data /app/storage /app/backups

USER fluxis

EXPOSE 5000

ENTRYPOINT ["/usr/local/bin/backend-entrypoint.sh"]
