# Portal ERP – otwarte kwestie

Uwagi zebrane podczas migracji Portalu ERP z Figmy (branch `feature/erpPortal`).
Do przejrzenia i rozstrzygnięcia po ukończeniu całego modułu.

## Do decyzji (produkt / projekt)

- **Licznik „Wnioski w toku”** (KPI na Pulpicie i badge zakładki „Wnioski”) liczy wnioski
  „Do akceptacji” + „Wersja robocza”, zgodnie z wartością „2” w Figmie. Wnioski „W realizacji”
  nie są liczone. Reguła: `ERP_PENDING_REQUEST_STATUSES` w `frontend/src/features/erp-portal/constants.ts`.
- **„Ostatnie wnioski” na Pulpicie** to 3 najnowsze wnioski bez wersji roboczych.
- **Wysokość nagłówka portalu** wynosi 117 px zamiast 112 px. Paddingi, przycisk i zakładki
  z Figmy sumują się do 117 px, więc ramka 112 px przycina zawartość. Do wyjaśnienia z projektantem.
- **Przełącznik motywu** jest w EOD, a w portalu go nie ma, bo nie ma go w Figmie.
  Czy dodać go do nagłówka portalu?
- **Font:** aplikacja używa Geist, Figma – Inter.
- **Kolor święta w kalendarzu** (Nieobecności): wartość z Figmy (`#e8eef6`) ma w jasnym motywie
  kontrast tła względem karty poniżej 3:1 (WCAG 1.4.11). W ciemnym motywie dobrano wartość spełniającą 3:1.
- **Kolory kafelków:** na Pulpicie wnioski mają kolor wg kategorii, a na liście Wniosków wszystkie
  są niebieskie. Urlop na Pulpicie jest niebieski, a w Nieobecnościach bursztynowy (wg statusu).
  Zgodne z Figmą, ale niespójne.
- **„Wypłacono w {rok}”** ma stały opis „od stycznia”.
- **Korekta czasu pracy poza katalogiem „Nowy wniosek”.** „Zgłoś korektę” (Czas pracy) prowadzi
  do formularza `work-time-correction`, którego nie ma w katalogu z Figmy (9 rodzajów). Typ został
  w `ERP_REQUEST_FORM_TYPES` jako formularz dostępny tylko z kontekstu. Czy dodać go do katalogu
  (grupa „Dane osobowe i informacje kadrowe”?), czy zostawić tylko jako akcję w Czasie pracy?
- **„Zaświadczenie o zarobkach”** (Wynagrodzenia) prowadzi do ogólnego formularza `certificate`
  z `?variant=salary` (katalog ma jedną pozycję „Zaświadczenia”: o zatrudnieniu, zarobkach lub
  wymiarze urlopu). Warianty `employment | salary | leave` są tylko podpowiedzią dla przyszłego
  formularza – do potwierdzenia przy jego projektowaniu.
- **Kolory kafelków w katalogu „Nowy wniosek”** wynikają z kategorii (Urlop – niebieski, Kadry –
  fioletowy, BHP – bursztynowy, IdeaBox – zielony). IdeaBox jest tu zielony, a na Pulpicie
  niebieski (`ERP_REQUEST_CATEGORY_TONES`) – zgodne z Figmą, ale niespójne.
- **Chip „Kadry”** w katalogu obejmuje kategorie `personal-data` i `hr` (grupa „Dane osobowe
  i informacje kadrowe”), a w filtrach listy Wniosków to osobne kategorie („Dane osobowe”, „Kadry”).
- **Wyszukiwanie w katalogu:** czy fraza ma trafiać do URL (`?q=`, dziś tylko `?category=`) i czy
  ma obejmować linię procesu (np. „HR”, „przełożony”)? Dziś szuka po tytule i opisie.
- **Ikony kart katalogu:** wszystkie mają ikonę dokumentu (Figma). Zostawić wspólną czy dać
  ikonę per rodzaj?
- **SLA na kartach** („ok. 1 dzień”, „tego samego dnia”) to dane mock. Kto jest źródłem prawdy:
  konfiguracja workflow w ERP czy treść redakcyjna?
- **Kontakt awaryjny** („Powiadomienie osoby bliskiej”) w Figmie wymaga akceptacji HR. Czy zmiana
  kontaktu awaryjnego naprawdę ma przechodzić akceptację?

## Brakujące widoki i funkcje

- „Szczegóły →” przy wniosku: brak widoku szczegółów, jest tylko komunikat „dostępne wkrótce”.
- Pobieranie PDF (paski wypłat, dokumenty podatkowe): brak endpointu, jest tylko komunikat.
- „Pobierz zestawienie” (Czas pracy): eksport CSV generowany z danych mock po stronie klienta.
  Docelowo powinien to robić serwer.
- Wylogowanie (`useLogout`) tylko przenosi na ekran logowania, bez unieważnienia sesji.
- Badge przy zakładce „Wnioski” to dane mock (`useErpNavCounters`).
- Formularze wniosków (`/erp-portal/requests/new/:type`) to placeholder – katalog „Nowy wniosek”
  linkuje do nich, ale treść formularzy dostarczy osobne zadanie.
- Katalog rodzajów wniosków to dane mock; docelowo serwer powinien zwracać tylko rodzaje dostępne
  dla pracownika (uprawnienia, umowa).
- Metadane formularzy (nazwa, komponent) są w lokalnym rejestrze `request-forms/registry.ts`.
  Czy docelowo definicje formularzy (pola, warianty) ma dostarczać endpoint?
- Stare linki `/erp-portal/requests/new?type=…` otwierają katalog bez przekierowania do formularza.
- Dług techniczny: `RequestCatalogFilterChips` ≈ `my-center/AttentionFilterChips` (przy trzecim
  użyciu wydzielić `shared/components/FilterChipGroup`). Wiązanie chipu z `?category=` ≈
  `useDocumentTab` (wspólny `useRouteQueryEnum`).

## RBAC

- Trasy Wnioski, Wynagrodzenia, Moje dane i Pomoc nie mają uprawnień w RBAC Matrix
  (`TODO(RBAC)` w `frontend/src/router/index.ts`), więc każdy zalogowany ma do nich dostęp.
  Wynagrodzenia i dane osobowe to dane wrażliwe.
- Pulpit (`erp:dashboard:view`) pokazuje saldo urlopu, czas pracy i wypłatę, czyli dane z innych uprawnień.
- Mock użytkownika (SysAdmin) dostał uprawnienia `erp:*` tylko na potrzeby demo.
- `/erp-portal/requests/new/:type` nie sprawdza uprawnień do rodzaju wniosku: każdy zalogowany
  otworzy np. formularz urlopu. Potrzebny RBAC per rodzaj (np. `leave` ↔ `erp:leave:view`)
  w `meta`/guardzie i filtr katalogu po stronie serwera.

## Kontrakty API (przed podłączeniem backendu)

- Kwoty w groszach (int), daty i godziny bez strefy czasowej (czas lokalny).
- Dane wrażliwe (PESEL, rachunek) serwer ma zwracać już zamaskowane.
- Nowy typ nieobecności `childcare` („Opieka nad dzieckiem”) nie występuje jeszcze w żadnym kontrakcie.
- Schematy Zod walidują całą odpowiedź naraz: jedno niepasujące pole przełącza cały widok w stan błędu.
- Katalog rodzajów wniosków (`GET request-types`, kształt jak `request-catalog/mocks`) jest
  wyjątkiem: pozycje walidowane osobno, nieznany `type` lub niepoprawna pozycja jest ukrywana
  (ostrzeżenie w konsoli w dev). Do ustalenia z backendem: czy serwer może zwracać rodzaje,
  których klient nie zna, i jak wersjonować listę `type`.
