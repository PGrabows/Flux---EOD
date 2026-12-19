# Kontekst builda: katalog główny repozytorium
#   docker build -f infrastructure/docker/frontend/Dockerfile .
FROM node:22-alpine AS build

WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ .
RUN npm run build

# nginx bez roota (UID 101), nasłuch na 8080; pid i katalogi tymczasowe w /tmp.
FROM nginxinc/nginx-unprivileged:alpine

# Domyślnie produkcja (proxy TLS hosta przed kontenerem). Lokalnie: NGINX_TRUST_HOST_PROXY=false.
# Filtr envsubst: podmieniana jest tylko ta zmienna, zmienne nginx ($host itd.) zostają nietknięte.
ENV NGINX_TRUST_HOST_PROXY=true \
    NGINX_ENVSUBST_FILTER=NGINX_TRUST_HOST_PROXY

COPY --from=build /app/dist /usr/share/nginx/html
COPY infrastructure/nginx/nginx.conf /etc/nginx/templates/default.conf.template
COPY infrastructure/nginx/snippets/ /etc/nginx/snippets/
COPY infrastructure/nginx/real-ip/ /etc/nginx/fluxis/

EXPOSE 8080
