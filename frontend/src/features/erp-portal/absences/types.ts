import type { z } from 'zod'

import type { ErpHoliday } from '../schemas'
import type { ErpKpiItem, ErpListEntry } from '../types'
import type { absenceSchema, absencesDataSchema } from './schemas'

export type AbsencesData = z.infer<typeof absencesDataSchema>
export type Absence = z.infer<typeof absenceSchema>
/** Dzień (lub kilka dni) ustawowo wolny – wspólny typ portalu. */
export type AbsenceHoliday = ErpHoliday

/**
 * Rodzaj dnia w kalendarzu (kolejność ważności): `holiday` – dzień ustawowo wolny,
 * `leave-pending` / `leave-approved` – urlop (tylko dni robocze), `weekend`, `workday`.
 */
export type AbsenceCalendarDayKind =
  'holiday' | 'leave-pending' | 'leave-approved' | 'weekend' | 'workday'

/** Komórka siatki miesiąca (tydzień od poniedziałku, z dniami sąsiednich miesięcy). */
export interface AbsenceCalendarDay {
  /** `yyyy-MM-dd` – klucz i `datetime`. */
  date: string
  /** Numer dnia miesiąca. */
  dayOfMonth: number
  /** Dzień spoza wyświetlanego miesiąca – wyszarzony, bez wyróżnień. */
  isOutside: boolean
  isToday: boolean
  kind: AbsenceCalendarDayKind
  /** Pełny opis dla czytników ekranu, np. „czwartek, 3 grudnia 2026 – Urlop wypoczynkowy (do akceptacji)”. */
  label: string
  /** Krótki opis wyróżnienia (podpowiedź `title`), np. „Wigilia”. */
  note?: string
}

export interface AbsenceCalendarMonth {
  /** `yyyy-MM`. */
  month: string
  /** „Grudzień 2026”. */
  title: string
  /** Tygodnie po 7 dni (Pn–Nd). */
  weeks: AbsenceCalendarDay[][]
}

/** Pozycja legendy kalendarza. */
export interface AbsenceLegendItem {
  kind: Exclude<AbsenceCalendarDayKind, 'weekend' | 'workday'>
  label: string
}

/** Dane Nieobecności przygotowane do wyświetlenia. */
export interface AbsencesViewModel {
  year: number
  kpis: ErpKpiItem[]
  planned: ErpListEntry[]
  history: ErpListEntry[]
  upcomingHolidays: ErpListEntry[]
  /** Miesiąc otwierany domyślnie w kalendarzu (`yyyy-MM`). */
  initialMonth: string
}
