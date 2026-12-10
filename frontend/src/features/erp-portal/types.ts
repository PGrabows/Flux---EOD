import type { AppRouteName } from '@/router/types'

/**
 * Prezentacyjny model użytkownika dla nagłówka Portalu ERP. Komponenty feature'a nie
 * zależą od `@/features/auth` – layout mapuje `CurrentUser` na ten kształt.
 */
export interface ErpPortalUser {
  displayName: string
  roleLabel: string
  email?: string
}

/**
 * Klucze liczników przy zakładkach portalu (konwencja jak w sidebarze: klucze danych
 * w camelCase, `id` pozycji i nazwy tras w kebab-case).
 */
export type ErpNavCounterKey = 'requests'

export type ErpNavCounters = Partial<Record<ErpNavCounterKey, number>>

/**
 * Pozycja nawigacji portalu – zakładka w nagłówku albo link w menu użytkownika.
 * Widoczność wynika z wymagań trasy docelowej (`meta.permission`/`meta.feature`) –
 * nawigacja nie deklaruje własnych uprawnień.
 */
export interface ErpNavItem {
  id: string
  label: string
  to: { name: AppRouteName }
  /** Klucz licznika (badge); brak – pozycja bez badge. */
  counterKey?: ErpNavCounterKey
  /** Opis licznika dla czytników ekranu, np. „oczekujące” → „Wnioski, oczekujące: 2”. */
  counterLabel?: string
}

/* ── Wspólne komponenty prezentacyjne portalu (components/ui) ── */

/**
 * Wariant kolorystyczny kafelka ikony i plakietki (Figma): niebieski, fioletowy, zielony,
 * bursztynowy, czerwony, neutralny. Klasy – `ERP_TONE_TILE_CLASSES`/`ERP_TONE_BADGE_CLASSES`.
 */
export type ErpTone = 'blue' | 'violet' | 'green' | 'amber' | 'red' | 'neutral'

/** Rozmiar plakietki: `sm` – 11 px (karty pulpitu, tabele), `md` – 12 px (listy wniosków). */
export type ErpBadgeSize = 'sm' | 'md'

/** Kafelek KPI (`ErpKpiGrid`/`ErpKpiCard`). */
export interface ErpKpiItem {
  id: string
  label: string
  /** Sformatowana wartość, np. „14 dni”, „6 120,00 PLN”. */
  value: string
  description?: string
  tone: ErpTone
}

/** Wiersz listy w karcie sekcji (`ErpListItem`). */
export interface ErpListEntry {
  id: string
  title: string
  /** Linia pod tytułem, np. „WNI-2026-00412 · 10 lis 2026”. */
  meta?: string
  tone: ErpTone
  /** Etykieta statusu (plakietka po prawej), np. „Do akceptacji”. */
  status?: string
  /** Kolor plakietki statusu – z mapy statusów domeny (enum), nie z etykiety. */
  statusTone?: ErpTone
}

/** Para „etykieta / wartość” (`ErpFieldGrid`, `ErpStatList`). */
export interface ErpLabeledValue {
  id: string
  label: string
  value: string
}

/**
 * Formularz nowego wniosku (`?type=` trasy `erp-request-new`) – wybierany przez przyciski
 * akcji w zakładkach. Rodzaj formularza ≠ kategoria wniosku (filtr listy): np. korekta
 * czasu pracy i zaświadczenie trafiają do kategorii „Kadry”.
 */
export type ErpRequestFormType =
  | 'leave'
  | 'work-time-correction'
  | 'salary-certificate'
  | 'personal-data'
  | 'emergency-contact'
  | 'family-member'
  | 'generic'

/** Dzień wykresu tygodnia (`ErpWeekChart`) – wynik `toWeekChartDays`. */
export interface ErpWeekChartDay {
  /** Data ISO (`yyyy-MM-dd`) – klucz i opis dla czytników ekranu. */
  date: string
  /** Skrót dnia: „Pn”, „Wt”… */
  label: string
  /** Przepracowane minuty; `null` – brak danych (przyszły dzień, święto), `0` – bez pracy. */
  minutes: number | null
  /** Etykieta zamiast wartości, np. „Święto”. */
  note?: string
  /** Dzień bieżący – jaśniejszy słupek i pogrubiona etykieta. */
  isToday: boolean
}
