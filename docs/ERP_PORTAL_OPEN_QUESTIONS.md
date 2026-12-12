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
- **Okruszek formularzy wniosków:** Figma ma „‹ Wnioski” (lista), implementacja – „‹ Nowy wniosek”
  (katalog, z którego się przychodzi; tam też prowadzi „Anuluj”). Do potwierdzenia.
- **Formularze – wartości startowe:** Figma pokazuje stan wypełniony; formularz urlopu startuje
  pusty (poza rodzajem „Urlop wypoczynkowy” i polami „auto”).
- **Pole daty** jest natywne (`type="date"`) – format wyświetlania zależy od przeglądarki
  (np. „03.12.2026”), Figma: „3 gru 2026”. Własny date picker – do decyzji.
- **Mobile formularzy:** akcje („Anuluj”, „Zapisz wersję roboczą”, akcja główna) w pasku
  przyklejonym do dołu ekranu (< 640 px) – brak projektu mobile w Figmie.
- **Rodzaje urlopu we „Wniosku urlopowym”:** wypoczynkowy, opieka nad dzieckiem, bezpłatny (mock
  `leaveTypes`). Na żądanie i okolicznościowy mają osobne formularze w katalogu – czy mają być
  też na liście? Limit opieki nad dzieckiem (2 dni/rok) nie jest sprawdzany.
- **Saldo w formularzu urlopu** nie odejmuje wniosków oczekujących (np. 3–9 gru „Do akceptacji”)
  – jak w Figmie (14 → 9 dni). Czy złożenie drugiego wniosku na ten sam okres ma być blokowane
  (nakładanie się okresów)? Czy wniosek może obejmować dwa lata (saldo roczne) i daty wsteczne?
- **Porzucenie zmian:** „Anuluj” i nawigacja przy niezapisanych zmianach (także zmiana rodzaju
  formularza w adresie i „Wstecz”) pytają w dialogu („Porzucić zmiany?”); zapis wersji roboczej
  zeruje stan „niezapisanych zmian” (edycje wprowadzone w trakcie zapisu zostają niezapisane).
- **Dopisek „opcjonalnie”:** ujednolicony wg briefu – przy polu „· opcjonalnie” (Figma:
  „· opcjonalne”), przy sekcji „opcjonalnie” po prawej stronie nagłówka (jak w Figmie).
- **Wyszukiwarka w chipach** (IdeaBox – osoby/zespoły, Alert BHP – osoby): dziś zwykła lista
  rozwijana. Przy setkach pozycji potrzebna wyszukiwarka (combobox) – najlepiej po stronie
  serwera. Do decyzji przy podłączaniu API.
- **Enter w polu tekstowym składa wniosek** (cały formularz to `<form>`; w polach wielowierszowych
  Enter to nowa linia). Czy to pożądane w długich formularzach, czy Enter ma tylko przechodzić
  dalej?
- **Limity długości liczone w jednostkach UTF-16** (jak `maxlength` przeglądarki): emoji czy
  litery złożone liczą się jako 2 znaki, a licznik IdeaBox pokazuje tę samą wartość. Czy serwer
  liczy tak samo (UTF-16, punkty kodowe czy grafemy)? Licznik i walidacja liczą po przycięciu
  spacji.
- **IdeaBox – zgłoszenie anonimowe:** kroki oceny się nie zmieniają, pod polem jest podpowiedź
  „Koordynator i komisja nie zobaczą Twojego imienia i nazwiska”, a wysyłka ma `authorId: null`
  (serwer i tak zna nadawcę z sesji). Do ustalenia: czy anonimowość chroni tylko przed
  koordynatorem/komisją, czy także w systemie (lista Wniosków, logi); czy anonimowy pomysł
  bierze udział w kwartalnym konkursie (nagroda wymaga tożsamości); czy koordynator może dopytać
  autora; czy „uzupełnienie po wysłaniu” działa przy anonimowym zgłoszeniu.
- **IdeaBox – pola:** słowniki kategorii, osób/zespołów (chipy) i efektów to dane mock. Limity
  przyjęte bez projektu: tytuł 5–100 znaków (licznik pod polem, nie ma go w Figmie), opis
  20–2000 znaków, miejsce wdrożenia ≤ 150 znaków, osoby/zespoły 1–10. „Miejsce wdrożenia” to
  tekst swobodny – czy ma być słownikiem (dział/lokalizacja)? Czy „Osoby i zespoły” mają mieć
  wyszukiwarkę pracowników zamiast listy zespołów? Brak załączników w Figmie – czy mają być?
- **Zmiana danych osobowych – zakres:** rodzaje (mock): adres zamieszkania, adres do
  korespondencji, nazwisko, numer rachunku, telefon, e-mail – wg opisu w katalogu. Jeden rodzaj na
  wniosek (np. nazwisko + rachunek = dwa wnioski) – czy dopuścić kilka zmian naraz? Czy e-mail
  służbowy/telefon w ogóle zmienia pracownik (czy IT/kadry)? Brak stanu cywilnego, PESEL-u i
  dowodu – do decyzji.
- **Zmiana danych osobowych – reguły przyjęte bez projektu:** data obowiązywania ≥ dziś (bez
  zmian wstecznych – czy kadry dopuszczają?); dokument wymagany tylko przy nazwisku (`documentRequired`
  z serwera), przy rachunku podpowiedź „potwierdzenie z banku” bez wymogu; rachunek tylko polski
  IBAN (suma kontrolna) – co z rachunkami zagranicznymi?; kod pocztowy NN-NNN tylko dla Polski;
  „Inny adres” do korespondencji pokazuje drugi komplet pól adresu (Figma ma tylko wariant „Taki
  sam”); nowe dane identyczne z obecnymi są odrzucane. Słownik krajów to mock.
- **Zmiana nazwiska – normalizacja:** przed walidacją i wysyłką postać NFC, apostrofy
  typograficzne → `'`, półpauza/pauza → `-` (bez spacji wokół), zwinięte spacje. Wielkość liter
  nie jest poprawiana („kowalska-nowak” przejdzie) – czy formularz ma ją korygować (np. pierwsza
  litera członów wielka), czy zostawić kadrom?
- **Załączniki – HEIC:** zdjęcia z iPhone'a (HEIC/HEIF) są odrzucane (dozwolone: PDF, DOCX, XLSX,
  JPG, PNG). Czy dopuścić HEIC (konwersja po stronie serwera), szczególnie w Alercie BHP?
- **Alert BHP – wyróżnienie 112:** przy priorytecie „Krytyczny” lub „Tak, są poszkodowani”
  czerwona karta w panelu dostaje grubszą ramkę, a pod polem pojawia się przypomnienie
  „Najpierw zadzwoń pod 112…” (na mobile panel jest pod formularzem). Czy zamiast tego blokować
  wysyłkę do potwierdzenia telefonu, wysyłać alert od razu do inspektora (SMS/push), albo
  automatycznie podnosić priorytet do „Krytyczny” przy poszkodowanych? Czy „wew. 120” jako link
  `tel:120` ma sens (działa tylko w telefonii zakładu) – może pełny numer?
- **Alert BHP – kolory priorytetów:** Figma: kropka „Wysoki” i wybrana karta/wiersz czasu
  reakcji – pomarańcz (#c2410c / #ffedd5 / #fdba74). Brak tokenów pomarańczowych – wybrana karta
  i wiersz są bursztynowe (`--eod-status-in-approval` + `--eod-chart-warning`), kropka „Wysoki”
  – `--eod-chart-warning`. Dodać tokeny `--eod-priority-*` (light + dark)?
- **Alert BHP – reguły przyjęte bez projektu:** data/godzina zdarzenia nie późniejsza niż „teraz”
  serwera (`asOf` + czas od pobrania danych) i nie starsza niż rok; opis ≤ 2000, miejsce ≤ 200
  znaków; zgłaszający zawsze na liście osób (bez „×”). Słowniki rodzajów zdarzeń, obszarów,
  osób, odpowiedzi „Czy zagrożenie nadal występuje” / „Czy ktoś został poszkodowany” (w tym
  „Nie wiem”) oraz przykłady w „jak poważne jest zdarzenie?” (rozwijany opis zamiast popovera)
  to mock. Czy priorytet ustawia zgłaszający, czy tylko sugeruje (ostatecznie inspektor)?
  Wypadek przy pracy ma osobną procedurę (protokół powypadkowy) – czy ten formularz ma ją
  uruchamiać? Lista osób: docelowo wyszukiwarka pracowników + osoby spoza firmy (świadkowie)?

## Brakujące widoki i funkcje

- „Szczegóły →” przy wniosku: brak widoku szczegółów, jest tylko komunikat „dostępne wkrótce”.
- Pobieranie PDF (paski wypłat, dokumenty podatkowe): brak endpointu, jest tylko komunikat.
- „Pobierz zestawienie” (Czas pracy): eksport CSV generowany z danych mock po stronie klienta.
  Docelowo powinien to robić serwer.
- Wylogowanie (`useLogout`) tylko przenosi na ekran logowania, bez unieważnienia sesji.
- Badge przy zakładce „Wnioski” to dane mock (`useErpNavCounters`).
- Formularze wniosków (`/erp-portal/requests/new/:type`): gotowe „Wniosek urlopowy”, „Zmiana
  danych osobowych”, „IdeaBox” i „Alert BHP”; pozostałe rodzaje pokazują „Formularz będzie
  dostępny wkrótce”.
- Złożenie/wersja robocza to mock w pamięci (numer z licznika) – nowy wniosek nie pojawia się na
  liście Wniosków ani w licznikach (dane demo są statyczne). Brak widoku listy wersji roboczych
  i wznowienia edycji wersji roboczej.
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
- **Formularze wniosków:** `GET /erp/me/requests/forms/<rodzaj>` (słowniki, saldo, przełożony,
  kroki obiegu, dni wolne), `POST /erp/me/requests` (multipart: `{ type, values }` + pliki) →
  `{ id, number, status }`, 422 z błędami pól (mapowanie na pola formularza – do zrobienia),
  `PUT /erp/me/requests/drafts/:id?`. Liczbę dni roboczych klient tylko szacuje (weekendy, święta)
  – wiążąco liczy serwer (etat, grafik). Pliki: serwer sprawdza rozmiar ≤ 25 MB, rzeczywisty typ
  (PDF, DOCX, XLSX, JPG, PNG) i nazwę; limit liczby plików na wniosek (klient: 10) do ustalenia.
- Dni ustawowo wolne są wspólnymi danymi demo (`erp-portal/mocks/holidays.json`) Nieobecności
  i formularza urlopu – docelowo jeden endpoint kalendarza zakładu. Horyzont kalendarza: dane
  sięgają 6.01.2027 – dla urlopu po tej dacie szacunek dni roboczych jest zawyżony (święta nie są
  odejmowane). Ile lat naprzód ma zwracać serwer?
- **Słowniki formularzy** (rodzaje urlopu, kraje, kategorie, obszary, osoby) mają w mockach jeden
  kształt `{ id, label }` (osoby – opcjonalnie `department`). Do uzgodnienia z backendem: ten
  sam kształt w API, kolejność (serwer czy klient sortuje), język etykiet.
- **Tożsamość pracownika:** autor IdeaBox i zgłaszający Alert BHP to wspólne
  `erp-portal/mocks/employee.json` (`emp-00482`, Jan Kowalski) doklejane w fetcherach, bo profil
  („Moje dane”) nie zwraca `id` pracownika. Skąd docelowo brać `id` – profil, sesja czy kontekst
  formularza?
- **„Dziś/teraz” formularzy:** liczone zegarem serwera (`asOf` + czas od pobrania danych):
  data obowiązywania zmiany danych ≥ dziś, zdarzenie BHP ≤ teraz. Urlop nie ma dolnej granicy –
  czy daty wsteczne (np. rozliczenie urlopu po fakcie) są dozwolone i do ilu dni wstecz?
- **Odświeżanie danych formularza w trakcie edycji:** wartości startowe ustawiane są raz
  (po pierwszym wczytaniu); późniejsze odświeżenie (np. po zapisie wersji roboczej) zmienia
  słowniki, ale nie wartości. Co, gdy wybrana pozycja zniknie ze słownika (np. zastępca odszedł)?
  Dziś walidacja pokaże „Wybierz … z listy” dopiero przy wysyłce – czy informować od razu?
- **Błędy 422 → pola:** mapowanie błędów serwera na pola formularza nie jest zrobione. Payload
  „Zmiany danych osobowych” jest zagnieżdżony (`newData.address.street`), a pola formularza
  płaskie (`street`, `correspondenceStreet`) – potrzebna umowa o ścieżkach błędów.
- **Wersje robocze z plikami:** zapis wersji roboczej wysyła też załączniki (multipart). Czy
  serwer przechowuje pliki szkicu? Jak wznowić szkic (`GET drafts/:id` → wartości + metadane
  plików) i co z plikami, gdy szkic zostanie porzucony?
- **Idempotencja POST:** podwójne kliknięcie blokuje klient, ale przy zerwanym połączeniu ponowienie
  może utworzyć drugi wniosek. Czy API przyjmie nagłówek `Idempotency-Key` (generowany per
  otwarcie formularza)?
- **Urlop – nakładanie się i przełom roku:** czy serwer odrzuca wniosek nakładający się na
  oczekujący/zaakceptowany urlop (klient tego nie sprawdza)? Urlop przez Nowy Rok – z którego
  salda (rocznego) odejmować dni po 1 stycznia? Klient porównuje całość z saldem bieżącego roku.
- Dane wrażliwe (PESEL, rachunek) serwer ma zwracać już zamaskowane.
- Nowy typ nieobecności `childcare` („Opieka nad dzieckiem”) nie występuje jeszcze w żadnym kontrakcie.
- Schematy Zod walidują całą odpowiedź naraz: jedno niepasujące pole przełącza cały widok w stan błędu.
- Katalog rodzajów wniosków (`GET request-types`, kształt jak `request-catalog/mocks`) jest
  wyjątkiem: pozycje walidowane osobno, nieznany `type` lub niepoprawna pozycja jest ukrywana
  (ostrzeżenie w konsoli w dev). Do ustalenia z backendem: czy serwer może zwracać rodzaje,
  których klient nie zna, i jak wersjonować listę `type`.
