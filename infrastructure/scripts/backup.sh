#!/usr/bin/env bash
# Kopia bazy i plików dokumentów z działającego kontenera backendu do katalogu poza Dockerem.
#
#   infrastructure/scripts/backup.sh <katalog>
#
# Wynik: <katalog>/db/fluxis-<czas UTC>.db (ostatnie KEEP sztuk) i <katalog>/files/ (wszystkie pliki).
# Najpierw baza, potem pliki: aplikacja nie zmienia ani nie usuwa plików, więc każdy plik wpisany
# w kopii bazy trafia też do kopii plików. Z tego samego powodu kopiowane są tylko nowe pliki.
#
# Zmienne: CONTAINER (domyślnie fluxis-backend-1), KEEP (domyślnie 14).
# Z innej maszyny, bez miejsca na VPS: DOCKER_HOST=ssh://<user>@<vps> infrastructure/scripts/backup.sh <katalog>
set -euo pipefail
export LC_ALL=C
umask 077 # kopie zawierają dane osobowe i skróty haseł

if [ $# -ne 1 ]; then
  echo "Użycie: $0 <katalog>" >&2
  exit 2
fi
CONTAINER="${CONTAINER:-fluxis-backend-1}"
KEEP="${KEEP:-14}"
if ! [[ "$KEEP" =~ ^[1-9][0-9]*$ ]]; then
  echo "KEEP musi być liczbą większą od zera." >&2
  exit 2
fi

mkdir -p "$1/db" "$1/files"
out="$(cd "$1" && pwd)"

# Jedno uruchomienie naraz. Po awarii serwera katalog blokady trzeba usunąć ręcznie.
lock="$out/.lock"
if ! mkdir "$lock" 2>/dev/null; then
  echo "Inna kopia jest w toku (albo została przerwana: usuń $lock)." >&2
  exit 1
fi
# Nowe dane trafiają najpierw tutaj, żeby przerwane kopiowanie nie zostawiło uciętego pliku.
work="$lock/work"
trap 'rm -rf "$lock"' EXIT
mkdir -p "$work/files"

run() { docker exec -i "$CONTAINER" "$@"; }

# 1. Baza
run flask ops backup-db --out /app/backups --keep "$KEEP"
name="$(run sh -c 'ls -1 /app/backups/fluxis-*.db | tail -n 1')"
name="${name##*/}"
run cat "/app/backups/$name" >"$work/$name"
expected="$(run sha256sum "/app/backups/$name" | cut -d ' ' -f 1)"
if command -v sha256sum >/dev/null; then actual="$(sha256sum "$work/$name")"; else actual="$(shasum -a 256 "$work/$name")"; fi
if [ "${actual%% *}" != "$expected" ]; then
  echo "Kopia bazy różni się od oryginału." >&2
  exit 1
fi
mv "$work/$name" "$out/db/$name"

# 2. Nowe pliki (tmp/ to niedokończone wysyłki)
run sh -c 'cd /app/storage/uploads && find . -type f ! -path "./tmp/*"' | sort >"$work/all"
(cd "$out/files" && find . -type f) | sort >"$work/have"
comm -23 "$work/all" "$work/have" >"$work/new"
if [ -s "$work/new" ]; then
  run tar -C /app/storage/uploads -cf - -T - <"$work/new" | tar -C "$work/files" -xf -
  while IFS= read -r file; do
    mkdir -p "$out/files/$(dirname "$file")"
    mv "$work/files/$file" "$out/files/$file"
  done <"$work/new"
fi

# 3. Stare kopie bazy – dopiero po udanej nowej
ls -1 "$out/db" | grep '^fluxis-.*\.db$' | sort -r | tail -n "+$((KEEP + 1))" | while IFS= read -r old; do
  rm -f "$out/db/$old"
done

echo "Kopia gotowa: $name, nowe pliki: $(wc -l <"$work/new" | tr -d ' '), razem plików: $(wc -l <"$work/all" | tr -d ' ')."
