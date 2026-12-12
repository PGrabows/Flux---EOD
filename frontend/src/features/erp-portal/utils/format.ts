import {
  differenceInCalendarDays,
  differenceInMinutes,
  format,
  isSameDay,
  isSameMonth,
  isSameYear,
  parseISO,
} from 'date-fns'
import { pl } from 'date-fns/locale'

import {
  formatPlAmount,
  formatPlCurrency,
  formatPlDate,
  formatPlMoney,
  pluralizePl,
} from '@/lib/format'

/*
 * Formatowanie wartości Portalu ERP (po polsku, zgodnie z Figmą). Daty przyjmują ISO
 * (`yyyy-MM-dd` lub `yyyy-MM-ddTHH:mm:ss`) – tak jak dane walidowane schematami.
 */

const DAY_FORMS = ['dzień', 'dni', 'dni'] as const
const WORKDAY_FORMS = ['dzień roboczy', 'dni robocze', 'dni roboczych'] as const

/** Pierwsza litera wielka: „czwartek” → „Czwartek”. */
export function capitalizePl(text: string): string {
  return text.charAt(0).toLocaleUpperCase('pl-PL') + text.slice(1)
}

/** „62 h 30 min”, „1 h”, „45 min”, „0 h”. */
export function formatErpDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (rest === 0) return `${hours} h`
  if (hours === 0) return `${rest} min`
  return `${hours} h ${rest} min`
}

/** Godziny z ułamkiem: 480 → „8 h”, 450 → „7,5 h”, 400 → „6,67 h”. */
export function formatErpHours(minutes: number): string {
  return `${formatPlAmount(minutes / 60)} h`
}

/** „14 dni”, „1 dzień”. */
export function formatErpDays(count: number): string {
  return `${count} ${pluralizePl(count, DAY_FORMS)}`
}

/** „5 dni roboczych”, „3 dni robocze”, „1 dzień roboczy”. */
export function formatErpWorkdays(count: number): string {
  return `${count} ${pluralizePl(count, WORKDAY_FORMS)}`
}

/**
 * Kwota w groszach z walutą: 612000 → „6 120,00 PLN”, −51526 → „−515,26 PLN” (twarde spacje,
 * minus U+2212). Wszystkie kwoty portalu są w groszach (`erpMinorAmountSchema`).
 */
export function formatErpCurrency(amountMinor: number, currency = 'PLN'): string {
  return formatPlCurrency(amountMinor / 100, currency)
}

/** Kwota w groszach bez waluty (tabele, składniki): 845000 → „8 450,00”. */
export function formatErpAmount(amountMinor: number): string {
  return formatPlMoney(amountMinor / 100)
}

/** „10 lis 2026”. */
export function formatErpDate(iso: string): string {
  return formatPlDate(iso)
}

/** Dwuliterowe skróty dni tygodnia (Figma) wg `getDay()` (0 – niedziela); date-fns ma „pon”. */
export const ERP_WEEKDAY_SHORT = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So'] as const

/** Skrót dnia tygodnia: czwartek → „Cz”. */
export function formatErpWeekdayShort(date: Date): string {
  return ERP_WEEKDAY_SHORT[date.getDay()]!
}

/** „10 lis”. */
export function formatErpShortDate(iso: string): string {
  return format(parseISO(iso), 'd MMM', { locale: pl })
}

/** „Czwartek, 12 listopada 2026”. */
export function formatErpLongDate(date: Date): string {
  return capitalizePl(format(date, 'EEEE, d MMMM yyyy', { locale: pl }))
}

/** Nazwa miesiąca z `yyyy-MM`: „październik”, z rokiem – „październik 2026”. */
export function formatErpMonth(month: string, withYear = false): string {
  return format(parseISO(`${month}-01`), withYear ? 'LLLL yyyy' : 'LLLL', { locale: pl })
}

/** Miesiące w miejscowniku („w listopadzie”) – date-fns nie ma tej formy. */
const MONTH_LOCATIVE = [
  'styczniu',
  'lutym',
  'marcu',
  'kwietniu',
  'maju',
  'czerwcu',
  'lipcu',
  'sierpniu',
  'wrześniu',
  'październiku',
  'listopadzie',
  'grudniu',
] as const

/** Miesiąc z `yyyy-MM` w miejscowniku: `2026-11` → „listopadzie”. */
export function formatErpMonthLocative(month: string): string {
  return MONTH_LOCATIVE[parseISO(`${month}-01`).getMonth()]!
}

/**
 * Zakres dat (półpauza): „3–9 gru 2026”, „28 lis – 2 gru 2026”, „30 gru 2026 – 2 sty 2027”;
 * jeden dzień – „24 gru 2026”.
 */
export function formatErpDateRange(fromIso: string, toIso: string): string {
  const from = parseISO(fromIso)
  const to = parseISO(toIso)
  if (isSameDay(from, to)) return formatErpDate(fromIso)
  if (isSameMonth(from, to)) return `${format(from, 'd')}–${formatErpDate(toIso)}`
  if (isSameYear(from, to)) return `${formatErpShortDate(fromIso)} – ${formatErpDate(toIso)}`
  return `${formatErpDate(fromIso)} – ${formatErpDate(toIso)}`
}

/** Czas względny wobec `asOf`: „przed chwilą”, „15 min temu”, „2 godz. temu”, „wczoraj”, „3 dni temu”. */
export function formatErpRelativeTime(atIso: string, asOf: Date): string {
  const at = parseISO(atIso)
  if (isSameDay(at, asOf)) {
    const minutes = Math.max(0, differenceInMinutes(asOf, at))
    if (minutes < 1) return 'przed chwilą'
    if (minutes < 60) return `${minutes} min temu`
    return `${Math.floor(minutes / 60)} godz. temu`
  }
  const daysAgo = differenceInCalendarDays(asOf, at)
  if (daysAgo < 1) return 'przed chwilą'
  if (daysAgo === 1) return 'wczoraj'
  return `${formatErpDays(daysAgo)} temu`
}

/** Elementy linii meta połączone „ · ” (puste pomijane). */
export function joinErpMeta(...parts: (string | null | undefined | false)[]): string {
  return parts.filter(Boolean).join(' · ')
}
