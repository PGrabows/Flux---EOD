# Retrospektywa Sprintu 4

## Podsumowanie

W trakcie sprintu 4 skupiono się na przeniesieniu kolejnych widoków z projektu Figmy do frontendu. Powstały widoki budżetów, „Moje centrum”, szczegóły dokumentu z obiegiem i komentarzami oraz formularz dodawania dokumentu. Dodano też testowo tryb ciemny. Frontend dalej działa wyłącznie na danych przykładowych. Integracja z backendem i wdrożenie modułu Portal ERP przechodzą na kolejny sprint.

Zmergowano 5 pull requestów (#35–#39). PR-y powstawały od 28.11 do 09.12.2026, a wszystkie zostały zmergowane 11.12.2026.

Zgłoszenia w Jira: Stories FE-73 – FE-78 (epik FE-55 „EOD – Frontend”) z subtaskami FE-79 – FE-98.

## Wykonane prace

### Budżety
- **#35** (FE-73) Lista budżetów i panel szczegółów budżetu według Figmy.
  - logika wyszukiwania z listy dokumentów wydzielona do wspólnej lokalizacji i użyta w budżetach, gotowa do użycia w kolejnych widokach

### Motyw ciemny
- **#36** (FE-74) Tryb ciemny na podstawie arkusza stylów prototypu z Figmy.
  - composable `useTheme`, przełącznik jasny / ciemny / systemowy
  - dostosowanie formularza logowania i powiadomień (Sonner) do obu motywów
  - testy przełącznika nie zostały ukończone w ramach PR

### Moje centrum
- **#37** (FE-75) Widok „Moje centrum” według Figmy.

### Dokumenty
- **#38** (FE-76) Szczegóły dokumentu:
  - widok z zakładkami według Figmy
  - działający prototyp zmiany statusów dokumentu i dodawania komentarzy
  - dane przykładowe dokumentów i budżetów są teraz ze sobą spójne
  - weryfikacja uprawnień przy otwieraniu dokumentu bezpośrednio z adresu
- **#39** (FE-77) Formularz dodawania dokumentu pod `/documents/new`:
  - 4 kroki i ekran podsumowania
  - podstawowe zabezpieczenie formularza przed manipulacją danych
  - weryfikacja rozszerzeń i liczby plików w załącznikach
  - refaktor: wspólny `DocumentStepMarker.vue` (stepper formularza i karta obiegu), kwoty w niezależnym od Vue `utils/amount.ts`, limity pól i plików zdefiniowane raz w `schemas.ts`, usunięte cykliczne importy

### Dokumentacja projektu
- `DEFINITION_OF_DONE.md` przeniesiony do `docs/`, zmiany w `.AGENTS.md` (zawarte w PR-ach sprintu).

### Testy i CI
- Wszystkie 5 PR-ów przeszło pełny zestaw 8 checków CI przed merge.

## Co poszło dobrze
- Szybkie tempo implementacji widoków: w jednym sprincie powstało pięć ekranów lub funkcji według Figmy.
- Wspólne elementy są wydzielane zamiast kopiowane: logika wyszukiwania, znacznik kroków, funkcje kwot, limity w schematach.
- Bezpieczeństwo nadal uwzględniane w frontendzie: weryfikacja uprawnień na trasie dokumentu, walidacja załączników, ochrona formularza.
- Opisy PR-ów (poza #37) jasno rozdzielają, co dodano, a co poprawiono.

## Co poprawić
- **Review:** tylko #35 i #39 mają zatwierdzone review. #36, #37 i #38 zostały zmergowane bez review. To ten sam problem co w sprincie 3.
- **Łańcuch PR-ów:** #36–#39 bazowały na sobie nawzajem, więc diffy rosły z każdym PR (od ok. 3,2 tys. do ok. 15,7 tys. dodanych linii) i zawierały commity poprzedników. Wszystkie zostały zmergowane naraz, 11.12, po 2–13 dniach otwarcia. Warto mergować częściej i dzielić pracę na mniejsze, niezależne kawałki.
- **Opisy PR:** #37 nie ma opisu zakresu ani sposobu weryfikacji.
- **Zmiany poza zakresem PR:** przeniesienie Definition of Done i zmiany `.AGENTS.md` pojawiały się w każdym PR zamiast w osobnym.
- **Śledzenie pracy:** zgłoszenia w Jira powstały dopiero po merge. PR-y nie mają też podpiętych zgłoszeń, etykiet ani kamienia milowego.
- **Tryb ciemny:** dodany testowo, bez ukończonych testów przełącznika (FE-84).

## Niezrealizowane z planu sprintu 3
- Logowanie po stronie backendu, `GET /api/auth/me` i usunięcie bypassu logowania.
- Połączenie listy dokumentów i sidebaru z API przez TanStack Query.
- Wdrożenie backendu i Docker Compose na serwer dev (FE-67 nadal w toku); weryfikacja demo na VPS i obrazów Docker.
- Start backendu bez `GEMINI_API_KEY`.

Z planu zrealizowano: kolejne widoki z Figmy oraz tryb ciemny (częściowo).

## Plan na następny sprint
- Wdrożyć moduł Portal ERP (FE-78, subtaski FE-95 – FE-98); najpierw doprecyzować zakres.
- Dokończyć testy przełącznika motywu (FE-84) i sprawdzić tryb ciemny na wszystkich widokach.
- Zaimplementować logowanie po stronie backendu i usunąć bypass logowania.
- Połączyć widoki z API zamiast danych przykładowych; zacząć od listy i szczegółów dokumentów.
- Dokończyć wdrożenie Docker Compose na serwer dev (FE-67).
- Naprawić start backendu bez `GEMINI_API_KEY`.
- Proces: review obowiązkowe przed merge, klucz zgłoszenia Jira w tytule PR (np. `FE-78 …`), krótsze życie PR-ów zamiast łańcuchów.