# Infrastruktura i wdrożenie Fluxis EOD na VPS

Dotyczy `compose.yaml` oraz plików w `infrastructure/`. Szczegóły decyzji: `docs/AUTH_BACKEND_PLAN.md` §8–§9 i `docs/.ARCHITECTURE.md` §8.

## Architektura

```text
Internet ──HTTPS──> proxy TLS hosta (nginx/Caddy/Apache na VPS)
                        │  http://127.0.0.1:8080
                        ▼
                   frontend (nginx-unprivileged, UID 101, port 8080): SPA + /api/ -> backend:5000
                        │  sieć fluxis_default (172.30.0.0/24, brama 172.30.0.1), port backendu nie jest publikowany
                        ▼
                   backend (Flask + gunicorn, użytkownik fluxis, UID 10001)
                        ├── fluxis_backend-db       -> /app/data     (SQLite: fluxis.db)
                        ├── fluxis_backend-storage  -> /app/storage  (pliki/uploady)
                        └── fluxis_backend-backups  -> /app/backups  (kopie bazy)
```

- Nazwa projektu Compose jest stała (`name: fluxis`), więc wolumeny zawsze nazywają się `fluxis_backend-db`, `fluxis_backend-storage`, `fluxis_backend-backups`. Obrazy budowane przez Compose mają nazwy `fluxis/frontend:local` i `fluxis/backend:local` (`docker images fluxis/*`); każdy `--build` przenosi tag na nowy obraz, a stary zostaje jako nieoznaczony i usuwa go `docker image prune -f`.
- Baza danych to plik SQLite na wolumenie (decyzja D2). Nie instalujemy serwera bazy; schemat tworzą migracje przy pierwszym starcie.
- `DATABASE_URI` i `UPLOAD_FOLDER` są wymuszone w `compose.yaml` (nadpisują `backend/.env`), żeby baza i pliki zawsze trafiały na wolumeny.
- Start backendu (`infrastructure/scripts/backend-entrypoint.sh`): `flask db upgrade` → `flask auth seed-rbac` (idempotentny) → `flask documents seed` (typy i statusy dokumentów, idempotentny) → `gunicorn`. Jeśli migracja się nie powiedzie, gunicorn nie wystartuje.
- Healthchecki: backend `GET /api/health`, frontend `GET /nginx-health`. Frontend startuje dopiero, gdy backend jest zdrowy.
- Limity pamięci: backend 512 MB, frontend 192 MB (w tym do 128 MB na buforowane pliki w `/tmp`). Logi kontenerów mają rotację (3 × 10 MB).
- Oba kontenery działają bez roota, z `cap_drop: ALL`, `no-new-privileges` i `read_only: true`. Zapis możliwy tylko na wolumeny i `tmpfs` (`/tmp`; dla nginx także `/etc/nginx/conf.d`, gdzie trafia konfiguracja wygenerowana z szablonu).
- Podsieć sieci compose jest przypięta (`172.30.0.0/24`), bo nginx ufa `X-Forwarded-For` tylko od jej bramy. Jeśli na VPS ta podsieć jest zajęta, `docker compose up` zgłosi kolizję – zmień ją w `compose.yaml` **i** w `infrastructure/nginx/real-ip/real-ip-true.conf`.

## 1. Sprawdzenie VPS (przed pierwszym wdrożeniem, wyniki wpisz do PR)

- [ ] System operacyjny i wersja, wolny RAM (zalecane ≥ 1 GB) i dysk (zalecane ≥ 5 GB na obrazy, bazę i kopie).
- [ ] Docker Engine i plugin Compose zainstalowane? Wymagany `docker compose` ≥ 2.20 (`docker compose version`), bo deploy używa `up --wait --wait-timeout`.
- [ ] `git` i `curl` dostępne na serwerze.
- [ ] Co obecnie serwuje demo (nginx / Apache / Caddy na hoście)? Domena? Czy TLS (np. Let's Encrypt) już działa?
- [ ] Czy port `8080` na `127.0.0.1` jest wolny (`ss -ltnp | grep 8080`)?
- [ ] Czy podsieć `172.30.0.0/24` jest wolna (`docker network ls -q | xargs -r docker network inspect --format '{{.Name}} {{range .IPAM.Config}}{{.Subnet}}{{end}}'`, `ip route`)?
- [ ] Czy na VPS nie działają inne usługi/użytkownicy, którzy mogliby łączyć się z `127.0.0.1:8080` z pominięciem proxy hosta (patrz §5)?
- [ ] Firewall (`ufw status`): z zewnątrz otwarte tylko SSH, 80 i 443. Portu 8080 nie otwieramy.

## 2. Przygotowanie VPS (jednorazowo, ręcznie)

1. Zainstaluj Docker Engine i plugin Compose (oficjalne repozytorium Dockera dla danej dystrybucji).
2. Użytkownik wdrożeniowy (ten z sekretu `SERVER_USER`) musi móc uruchamiać `docker` bez `sudo`: `sudo usermod -aG docker <user>` i ponowne zalogowanie. Członkostwo w grupie `docker` daje uprawnienia równoważne rootowi – używaj dedykowanego użytkownika i klucza SSH.
3. Sklonuj repozytorium do katalogu wdrożenia (np. `/srv/fluxis`, ta ścieżka trafia do sekretu `SERVER_DEPLOY_DIR`) i przełącz na `main`. Dla prywatnego repozytorium dodaj na GitHubie **deploy key tylko do odczytu** i klonuj przez SSH.
   ```bash
   sudo mkdir -p /srv/fluxis && sudo chown <user>:<user> /srv/fluxis
   git clone git@github.com:<org>/<repo>.git /srv/fluxis
   ```
   W tym katalogu nie wprowadzaj zmian ręcznie: deploy robi `git merge --ff-only` i zatrzyma się, jeśli historia się rozjedzie.
4. Utwórz `backend/.env` (patrz §4), z prawami `600`:
   ```bash
   cd /srv/fluxis
   cp backend/.env.example backend/.env
   chmod 600 backend/.env
   ```
5. Skonfiguruj proxy TLS hosta (patrz §5).
6. Wykonaj pierwsze uruchomienie (§6), a potem włącz automatyczny deploy (§3).

## 3. Automatyczny deploy (GitHub Actions, `.github/workflows/deploy.yml`)

Na push do `main` po zielonych testach (frontend i backend):

1. `build-and-deploy` – jak dotąd buduje i kopiuje statyczne demo przez SCP do `SERVER_PATH`.
2. `deploy-backend` – SSH na VPS: `git fetch` + `git merge --ff-only origin/main` w `SERVER_DEPLOY_DIR`, `docker compose up -d --build --remove-orphans --wait`, `docker compose ps`, health check `http://127.0.0.1:8080/api/health`, `docker image prune -f` (tylko nieużywane obrazy, wolumeny zostają).
3. `verify-deployment` – sprawdza demo jak dotąd, a gdy backend jest włączony: publiczne `GET /api/health` → 200 oraz `GET /api/auth/me` bez ciasteczka → 401 `not_authenticated`.

Job `deploy-backend` jest **wyłączony**, dopóki w repozytorium nie ustawisz zmiennej (Settings → Secrets and variables → Actions → Variables) `BACKEND_DEPLOY_ENABLED=true`. Ustaw ją dopiero po przygotowaniu VPS (§2) i gdy backend z autoryzacją jest na `main` (plan §13, krok 12).

### Sekrety i zmienne GitHub

Akcje `appleboy/ssh-action` i `appleboy/scp-action` są przypięte do SHA commitów tagów (`v1.2.0`, `v0.1.7`). Akcje `actions/*` nadal używają tagów – przypięcie ich do SHA to follow-up.

| Nazwa | Rodzaj | Status | Opis |
|---|---|---|---|
| `SERVER_HOST`, `SERVER_USER`, `SERVER_PORT`, `SSH_PRIVATE_KEY` | secret | istniejące | używane też przez SCP demo |
| `SERVER_PATH` | secret | istniejący | katalog statycznego demo |
| `DEV_SERVER_URL` | secret | istniejący | publiczny URL demo |
| `SERVER_DEPLOY_DIR` | secret | **nowy** | katalog klonu repozytorium na VPS, np. `/srv/fluxis` |
| `SERVER_SSH_FINGERPRINT` | secret | **nowy** | odcisk SHA256 klucza hosta SSH; wymagany przez `deploy-backend`, używany też przez SCP demo |
| `APP_SERVER_URL` | secret | **nowy, opcjonalny** | publiczny URL aplikacji z backendem (np. `https://app.example.com`); gdy brak, używany jest `DEV_SERVER_URL` |
| `BACKEND_DEPLOY_ENABLED` | variable | **nowa** | `true` włącza `deploy-backend` i sprawdzanie API |

Odcisk klucza hosta odczytaj **na serwerze** (nie przez sieć, bo to właśnie ma chronić przed podstawionym serwerem):

```bash
for k in /etc/ssh/ssh_host_*_key.pub; do ssh-keygen -lf "$k"; done
# wartość sekretu: sam odcisk, np. SHA256:AbCd...
```

Klient SSH akcji wybiera typ klucza sam (zwykle ECDSA lub Ed25519). Jeśli deploy kończy się błędem niezgodności odcisku, użyj odcisku klucza innego typu.

Przy nieudanym health checku workflow nie wypisuje logów aplikacji do CI. Logi czyta się na serwerze: `cd <SERVER_DEPLOY_DIR> && docker compose logs --tail 200 backend`.

## 4. Sekrety aplikacji (`backend/.env` na VPS)

- Plik tworzony ręcznie na serwerze, prawa `600`, nigdy nie commitowany (jest w `.gitignore` i `.dockerignore`).
- Pełna lista zmiennych: `backend/.env.example` i `docs/AUTH_BACKEND_PLAN.md` §6. Wartości produkcyjne:

| Zmienna | Produkcja (VPS) | Lokalnie (Compose bez proxy hosta) |
|---|---|---|
| `SECRET_KEY` | `python3 -c "import secrets; print(secrets.token_hex(32))"` | dowolna losowa |
| `AUTH_COOKIE_SECURE` | `true` | `false` |
| `ALLOWED_ORIGINS` | `https://<domena aplikacji>` | `http://localhost:8080` |
| `TRUSTED_PROXY_HOPS` | `2` | `1` |
| `DATABASE_URI`, `UPLOAD_FOLDER` | ignorowane – ustawia je `compose.yaml` | jak obok |
| `STORAGE_MIN_FREE_MB` | opcjonalny (domyślnie 500); poniżej tylu MB wolnego miejsca pliki są odrzucane (507) | jak obok |
| `UPLOAD_DAILY_LIMIT_MB` | opcjonalny (domyślnie 1024): ile MB plików jeden użytkownik może dodać w 24 godziny | jak obok |
| `AUTH_COOKIE_NAME` | nie zmieniaj: nginx używa nazwy `fluxis_session` do limitu wysyłek (`infrastructure/nginx/nginx.conf`) | jak obok |
| `GEMINI_API_KEY` | opcjonalny | opcjonalny |

- Haseł użytkowników nie umieszczamy w `.env` – administratora tworzy się interaktywnie (§6).

## 5. TLS i łańcuch proxy (`TRUSTED_PROXY_HOPS`, `NGINX_TRUST_HOST_PROXY`)

Logowanie (`AUTH_COOKIE_SECURE=true`) wymaga HTTPS. **Nie wdrażaj autoryzacji po czystym HTTP.**

Łańcuch na VPS: proxy TLS hosta → nginx w kontenerze → gunicorn. To **2** proxy, więc `TRUSTED_PROXY_HOPS=2`. Zbyt wysoka wartość pozwala klientom podszywać się pod inny IP przez `X-Forwarded-For` (obejście limitów logowania); zbyt niska sprawia, że backend widzi adres proxy zamiast klienta.

| Wariant | `NGINX_TRUST_HOST_PROXY` (compose) | `TRUSTED_PROXY_HOPS` (`backend/.env`) |
|---|---|---|
| VPS za proxy TLS hosta | `true` (domyślnie) | `2` |
| Lokalnie, bez proxy hosta | `false` | `1` |

Jak to działa (`infrastructure/nginx/`):

- `nginx.conf` jest szablonem. Przy starcie kontenera obraz nginx podstawia w nim `NGINX_TRUST_HOST_PROXY` (envsubst) i dołącza `real-ip/real-ip-true.conf` albo `real-ip/real-ip-false.conf`. Inna wartość niż `true`/`false` zatrzymuje nginx przy starcie.
- `true`: nginx ufa `X-Forwarded-For` **tylko od bramy sieci compose `172.30.0.1`** – z tego adresu przychodzą połączenia z hosta przez opublikowany port. Bierze ostatni adres z nagłówka (`real_ip_recursive off`), więc `limit_req` dla `/api/auth/login` liczy rzeczywistych klientów, a nie jeden adres proxy.
- `false`: `X-Forwarded-For` od klienta jest ignorowany przy ustalaniu adresu (limit liczy adres połączenia).
- `X-Forwarded-Proto` jest przekazywany jako łańcuch (`https, http`): wartość od proxy hosta + własny schemat. Backend (`ProxyFix(x_proto=TRUSTED_PROXY_HOPS)`) wybiera z niego `https`.

Wymagania bezpieczeństwa dla wariantu `true`:

1. Proxy hosta **MUSI nadpisywać** `X-Forwarded-For` adresem klienta (`proxy_set_header X-Forwarded-For $remote_addr;`), a nie dopisywać do wartości od klienta.
2. Z `127.0.0.1:8080` **nie może łączyć się nic poza proxy hosta**. Każdy proces na hoście (i każdy kontener, który dotrze do portu przez bramę) może ustawić dowolny `X-Forwarded-For`. Na VPS nie uruchamiaj innych usług ani kont, które mogłyby to wykorzystać.
3. Port jest publikowany tylko na `127.0.0.1` (`"127.0.0.1:8080:8080"` w `compose.yaml`). Nie zmieniaj go na `0.0.0.0` / `8080:8080`.

Przykład proxy hosta (nginx na VPS, certyfikat np. z certbota):

```nginx
server {
    listen 443 ssl;
    server_name app.example.com;
    # ssl_certificate / ssl_certificate_key – z certbota

    # HSTS: przeglądarka przez rok łączy się z domeną tylko po HTTPS.
    # includeSubDomains / preload dodaj dopiero, gdy wszystkie subdomeny mają HTTPS.
    add_header Strict-Transport-Security "max-age=31536000" always;

    client_max_body_size 17m;   # plik do 16 MB + narzut multipart

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        # MUSI nadpisywać (nie $proxy_add_x_forwarded_for) – patrz wymagania wyżej.
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    listen 80;
    server_name app.example.com;
    return 301 https://$host$request_uri;
}
```

Caddy: `app.example.com { reverse_proxy 127.0.0.1:8080 }` – TLS ustawia sam, a `X-Forwarded-For` z adresem klienta nadpisuje domyślnie (nie ufa nagłówkom od klientów, dopóki nie skonfigurujesz `trusted_proxies`). HSTS: `header Strict-Transport-Security "max-age=31536000"`.

### Nagłówki bezpieczeństwa

`infrastructure/nginx/snippets/fluxis-security-headers.conf` ustawia CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (+ `frame-ancestors 'none'`), `Referrer-Policy` i `Permissions-Policy` dla wszystkich odpowiedzi. HSTS ustawia proxy hosta (to ono obsługuje HTTPS).

CSP dopuszcza jeden skrypt inline – ustawienie motywu w `frontend/index.html` – przez jego skrót SHA-256. Po każdej zmianie tego skryptu przelicz skrót i podmień go w snippecie (inaczej przeglądarka zablokuje skrypt i motyw ciemny mignie jasnym tłem):

```bash
python3 -c "import re,hashlib,base64;s=open('frontend/index.html',encoding='utf-8').read();m=re.search(r'<script>(.*?)</script>',s,re.S);print('sha256-'+base64.b64encode(hashlib.sha256(m.group(1).encode()).digest()).decode())"
```

Fonty Geist są ładowane z Google Fonts (`frontend/src/style.css`), dlatego CSP dopuszcza `fonts.googleapis.com` i `fonts.gstatic.com`.

### Statyczne demo obok aplikacji

Demo (`SERVER_PATH`, podkatalog `/app/`, build w trybie `VITE_DEMO_MODE` z sesją-makietą) zostaje bez zmian. Zalecane: aplikację z backendem wystaw pod osobną (sub)domeną (np. `app.example.com`, sekret `APP_SERVER_URL`). Demo nie wysyła zapytań do `/api` i nie używa ciasteczka `fluxis_session` (`Path=/api`). Jeśli aplikacja ma działać na tej samej domenie co demo, proxy hosta musi kierować `/api/` do `127.0.0.1:8080`, a wtedy pełna aplikacja i demo nie mogą jednocześnie zajmować `/`.

### Uruchomienie lokalne (bez proxy hosta)

Nie kopiuj `backend/.env.example` bez zmian: jego wartości są pod `npm run dev` (Vite, port 5173). Przy stosie w Dockerze kończy się to błędem logowania „Serwer odrzucił żądanie ze względów bezpieczeństwa” (`403 csrf_failed`, w logu backendu `Origin 'http://localhost:8080' not in ALLOWED_ORIGINS`). Poniższe polecenia tworzą oba pliki z gotowymi wartościami (nadpisują istniejący `backend/.env`):

```bash
umask 077
cat > backend/.env <<EOF
SECRET_KEY=$(python3 -c "import secrets; print(secrets.token_hex(32))")
AUTH_COOKIE_SECURE=false
ALLOWED_ORIGINS=http://localhost:8080
TRUSTED_PROXY_HOPS=1
EOF
echo "NGINX_TRUST_HOST_PROXY=false" > .env   # .env obok compose.yaml (zmienne interpolacji compose, nie commitować)
docker compose up -d --build --wait
open http://localhost:8080
```

Pozostałe zmienne mają wartości domyślne (`backend/.env.example`). Po zmianie `backend/.env` wystarczy `docker compose up -d --wait` (kontener backendu zostanie odtworzony). Otwieraj aplikację pod dokładnie tym adresem, który jest w `ALLOWED_ORIGINS`: `http://127.0.0.1:8080` to inny origin niż `http://localhost:8080`.

Bez proxy hosta jedynym proxy jest nginx w kontenerze, więc `TRUSTED_PROXY_HOPS=1`, a `NGINX_TRUST_HOST_PROXY=false` sprawia, że `X-Forwarded-For` wysłany przez klienta nie zmienia adresu widzianego przez limit logowania. `X-Forwarded-Proto` to wtedy `http`.

## 6. Pierwsze uruchomienie (ręcznie, raz)

```bash
cd /srv/fluxis
docker compose up -d --build --wait     # migracje tworzą bazę w fluxis_backend-db, seed ról i uprawnień
docker compose ps                       # oba serwisy: healthy
curl -fsS http://127.0.0.1:8080/api/health

# Pierwszy administrator – hasło podawane interaktywnie (getpass), nigdy w argumencie ani w .env
docker compose exec backend flask auth create-admin --username jan.kowalski --display-name "Jan Kowalski"
```

Następnie zaloguj się przez UI pod publicznym adresem HTTPS i sprawdź wpis w audycie (`auth.admin.created`, `auth.login.success`).

Kolejne konta i role (komendy `flask auth create-user` i `flask auth assign-role`; dokładne opcje sprawdź w `--help`, hasło zawsze podawane interaktywnie):

```bash
docker compose exec backend flask auth create-user --help
docker compose exec backend flask auth assign-role --help
docker compose exec backend flask auth unlock --username jan.kowalski   # awaryjne odblokowanie konta
```

To czynności administracyjne wykonywane ręcznie, nie z crona. Na koniec ustaw `BACKEND_DEPLOY_ENABLED=true` w GitHubie.

## 7. Kopie zapasowe

Kopia to **baza i pliki razem**. Robi ją skrypt `infrastructure/scripts/backup.sh <katalog>` w trakcie pracy aplikacji:

1. kopia bazy (`flask ops backup-db`, 14 ostatnich plików w wolumenie `fluxis_backend-backups`) i jej skopiowanie do `<katalog>/db/`,
2. **potem** pliki dokumentów do `<katalog>/files/`. Aplikacja nigdy nie zmienia ani nie usuwa plików, więc każdy plik wpisany w kopii bazy jest też w kopii plików, a kolejne uruchomienia kopiują tylko nowe pliki.

Crontab użytkownika wdrożeniowego (`crontab -e`):

```cron
# Codziennie 02:15 – kopia bazy i plików; 02:45 – usunięcie wygasłych sesji
15 2 * * * /srv/fluxis/infrastructure/scripts/backup.sh "$HOME/fluxis-backup" >> "$HOME/fluxis-cron.log" 2>&1
45 2 * * * cd /srv/fluxis && docker compose exec -T backend flask auth purge-sessions >> "$HOME/fluxis-cron.log" 2>&1
# Niedziela 03:30 – sumy kontrolne wszystkich plików
30 3 * * 0 cd /srv/fluxis && docker compose exec -T backend flask ops check-storage --checksums >> "$HOME/fluxis-cron.log" 2>&1
```

Nikt nie dostaje powiadomienia, gdy kopia się nie uda. Raz w tygodniu sprawdź w `~/fluxis-cron.log`, czy ostatnia linia kopii to `Kopia gotowa: …`.

**Kopia poza VPS** jest konieczna: katalog na tym samym serwerze zniknie razem z nim. Wybierz jeden wariant:

```bash
# A. Z innej maszyny pobierz gotowy katalog (na VPS pliki zajmują dwa razy tyle miejsca)
rsync -av <user>@<vps>:fluxis-backup/ ./fluxis-backup/
# B. Uruchom skrypt na innej maszynie (repozytorium + klient Dockera); na VPS nic dodatkowego nie zostaje
DOCKER_HOST=ssh://<user>@<vps> infrastructure/scripts/backup.sh ./fluxis-backup
```

W wariancie A nie dodawaj `--delete`: usunięcie kopii na VPS usunęłoby też tę drugą. W wariancie B maszyna z kopią ma dostęp do Dockera na VPS, czyli uprawnienia roota.

Kopie zawierają dane osobowe, dokumenty i skróty haseł. Skrypt tworzy pliki z prawami `600`; maszyna z kopią powinna mieć szyfrowany dysk. Kopii nie umieszczaj w repozytorium. Skrypt **nie** kopiuje `backend/.env` – przechowuj go osobno, np. w menedżerze haseł.

Kontrola plików (tylko odczyt; kod wyjścia 1, gdy brakuje pliku lub jest uszkodzony):

```bash
docker compose exec -T backend flask ops check-storage              # obecność i rozmiar
docker compose exec -T backend flask ops check-storage --checksums  # także zawartość (SHA-256), wolniej
```

`no database row` to tylko ostrzeżenie: plik bez wpisu w bazie, np. po przywróceniu starszej kopii.

## 8. Przywracanie z kopii

Procedura przećwiczona lokalnie 2026-12-23 (utrata bazy i wszystkich plików). Powtórz ją raz na VPS po pierwszym wdrożeniu.

Zmiany zrobione po wykonaniu kopii przepadają, a numery `DOC-…` nadane w tym czasie zostaną użyte ponownie. Wracają też hasła, role i aktywność kont z chwili kopii: sprawdź konta wyłączone później.

```bash
cd /srv/fluxis            # nowy serwer: najpierw §2 (razem z backend/.env) i `docker compose build`
COPY=~/fluxis-backup
ls "$COPY/db"
BACKUP=<nazwa-pliku-fluxis-….db>

# 1. Zatrzymaj backend (nginx zostaje, /api zwraca 502 do czasu startu)
docker compose stop backend

# 2. Wgraj wybraną kopię bazy do wolumenu kopii
docker compose run --rm --no-deps -T -e BACKUP="$BACKUP" --entrypoint sh backend \
  -c 'umask 077; cat > "/app/backups/$BACKUP"' < "$COPY/db/$BACKUP"

# 3. Sprawdź kopię, odłóż bieżącą bazę (z plikami -wal/-shm) jako pre-restore-* i wstaw kopię
docker compose run --rm --no-deps -T -e BACKUP="$BACKUP" --entrypoint sh backend -c '
  set -eu
  src="/app/backups/$BACKUP"
  test -f "$src"
  python -c "import sqlite3,sys; r=sqlite3.connect(sys.argv[1]).execute(\"pragma integrity_check\").fetchone()[0]; print(r); sys.exit(r != \"ok\")" "$src"
  ts=$(date +%Y%m%d-%H%M%S)
  for f in fluxis.db fluxis.db-wal fluxis.db-shm; do
    if [ -f "/app/data/$f" ]; then mv "/app/data/$f" "/app/data/pre-restore-$ts-$f"; fi
  done
  cp "$src" /app/data/fluxis.db.restore
  mv /app/data/fluxis.db.restore /app/data/fluxis.db
' < /dev/null

# 4. Wgraj pliki. Istniejące zostaną zastąpione tymi z kopii, dodatkowe nie są usuwane.
tar -C "$COPY/files" -cf - . | docker compose run --rm --no-deps -T --entrypoint tar backend \
  -C /app/storage/uploads -xf -

# 5. Start (entrypoint dociągnie migracje, jeśli kopia ma starszy schemat) i kontrola
docker compose up -d --wait
curl -fsS http://127.0.0.1:8080/api/health
docker compose exec -T backend flask ops check-storage --checksums   # oczekiwane: 0 missing, 0 damaged
```

Gdy popsuła się tylko baza, pomiń krok 4; gdy tylko pliki – kroki 2 i 3. Po potwierdzeniu, że wszystko działa, usuń pliki `pre-restore-*` z `/app/data`.

## 9. Wycofanie wersji

```bash
cd /srv/fluxis
git checkout <poprzedni-sha>
docker compose up -d --build --wait
```

Migracje nie są cofane automatycznie. Jeśli nowsza wersja zmieniła schemat, przywróć bazę z kopii sprzed wdrożenia (§8). Deploy nie robi kopii sam, więc przed wdrożeniem ze zmianą schematu uruchom `backup.sh` (§7). Następny automatyczny deploy wraca na `main` (`git checkout main` + fast-forward).

## 10. Rozwiązywanie problemów

- Logi: `docker compose logs --tail 200 backend` / `frontend`.
- Backend w pętli restartów: zwykle błąd migracji lub brak/niepoprawny `backend/.env` (walidacja konfiguracji przy starcie).
- `Permission denied` na `/app/data` (wolumen utworzony wcześniej przez obraz działający jako root):
  ```bash
  docker compose stop backend
  docker run --rm -v fluxis_backend-db:/v alpine chown -R 10001:10001 /v
  docker compose up -d --wait
  ```
  (analogicznie dla `fluxis_backend-storage` i `fluxis_backend-backups`).
- Logowanie kończy się komunikatem „Serwer odrzucił żądanie ze względów bezpieczeństwa” (`403 csrf_failed`): `docker compose logs backend | grep csrf_failed`. Wpis `Origin '…' not in ALLOWED_ORIGINS` oznacza, że adres w pasku przeglądarki (schemat, host i port) nie jest w `ALLOWED_ORIGINS` w `backend/.env` – popraw wartość i uruchom `docker compose up -d --wait`. Wpis `missing/wrong X-CSRF-Token` przy innych żądaniach: odśwież stronę (frontend pobiera token z `/api/auth/me`).
- Logowanie działa, ale sesja ginie / ciasteczko nie jest ustawiane: sprawdź HTTPS, `AUTH_COOKIE_SECURE`, `TRUSTED_PROXY_HOPS` i czy proxy hosta wysyła `X-Forwarded-Proto: https`.
- Wszyscy dostają 429 przy logowaniu: nginx nie rozpoznaje adresu klienta – sprawdź `NGINX_TRUST_HOST_PROXY=true`, czy proxy hosta wysyła `X-Forwarded-For` i czy połączenia przychodzą z `172.30.0.1` (`docker compose logs frontend` pokazuje adresy klientów).
- Frontend nie startuje: `docker compose logs frontend`; najczęściej niepoprawna wartość `NGINX_TRUST_HOST_PROXY` (dozwolone `true`/`false`) albo kolizja podsieci `172.30.0.0/24` (§1).
- Błędy zapisu w backendzie (`Read-only file system`): kontener ma `read_only: true`; zapis jest możliwy tylko na wolumeny `/app/data`, `/app/storage`, `/app/backups` i do `/tmp`.
