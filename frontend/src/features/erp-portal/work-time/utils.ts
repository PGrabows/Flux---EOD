import { isSameDay, parseISO } from 'date-fns'

import { pluralizePl } from '@/lib/format'

import { ERP_WORK_TIME_STATUS_TONES } from '../constants'
import type { ErpKpiItem } from '../types'
import {
  formatErpDays,
  formatErpDuration,
  formatErpMonth,
  formatErpMonthLocative,
  formatErpShortDate,
  formatErpWeekdayShort,
  formatErpWorkdays,
  joinErpMeta,
} from '../utils/format'
import { toWeekChartDays } from '../utils/workWeek'
import type {
  WorkTimeData,
  WorkTimeEntry,
  WorkTimeEntryStatus,
  WorkTimeMonthSummary,
  WorkTimeRow,
  WorkTimeViewModel,
} from './types'

/** Etykiety statusów dnia ewidencji (kolor: `ERP_WORK_TIME_STATUS_TONES`). */
export const WORK_TIME_STATUS_LABELS: Record<WorkTimeEntryStatus, string> = {
  'in-progress': 'W toku',
  'awaiting-approval': 'Do akceptacji',
  approved: 'Zatwierdzony',
  rejected: 'Odrzucony',
}

/** Wartość pustej komórki (święto, brak danych). */
export const WORK_TIME_EMPTY_CELL = '—'

/** Wyjście w dniu, który jeszcze trwa. */
export const WORK_TIME_OPEN_CLOCK_OUT = 'w toku'

const PENDING_FORMS = ['oczekujący', 'oczekujące', 'oczekujących'] as const

/** Czas jak na zegarze: 360 → „6:00”, 450 → „7:30”, 30 → „0:30”. */
export function formatWorkTimeClock(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return `${hours}:${String(rest).padStart(2, '0')}`
}

/** „Cz 12 lis”. */
export function formatWorkTimeDay(iso: string): string {
  return `${formatErpWeekdayShort(parseISO(iso))} ${formatErpShortDate(iso)}`
}

/** Etykieta statusu dnia: święto – jego nazwa; nadgodziny – dopisek „· +1 h”. */
export function getWorkTimeStatusLabel(entry: WorkTimeEntry): string {
  if (entry.kind === 'holiday') return entry.name
  const label = WORK_TIME_STATUS_LABELS[entry.status]
  return entry.overtimeMinutes > 0
    ? joinErpMeta(label, `+${formatErpDuration(entry.overtimeMinutes)}`)
    : label
}

export function toWorkTimeRow(entry: WorkTimeEntry, asOf: Date): WorkTimeRow {
  const base: Pick<WorkTimeRow, 'date' | 'dateLabel' | 'status' | 'statusTone' | 'isToday'> = {
    date: entry.date,
    dateLabel: formatWorkTimeDay(entry.date),
    status: getWorkTimeStatusLabel(entry),
    statusTone: entry.kind === 'holiday' ? 'neutral' : ERP_WORK_TIME_STATUS_TONES[entry.status],
    isToday: isSameDay(parseISO(entry.date), asOf),
  }
  if (entry.kind === 'holiday') {
    return {
      ...base,
      clockIn: WORK_TIME_EMPTY_CELL,
      clockOut: WORK_TIME_EMPTY_CELL,
      breakLabel: WORK_TIME_EMPTY_CELL,
      workedLabel: WORK_TIME_EMPTY_CELL,
    }
  }
  return {
    ...base,
    clockIn: entry.clockIn,
    clockOut: entry.clockOut ?? WORK_TIME_OPEN_CLOCK_OUT,
    breakLabel: formatWorkTimeClock(entry.breakMinutes),
    workedLabel: formatWorkTimeClock(entry.workedMinutes),
  }
}

/** Dni ewidencji od najnowszego (jak w Figmie). */
export function sortTimesheet(entries: readonly WorkTimeEntry[]): WorkTimeEntry[] {
  return [...entries].sort((a, b) => b.date.localeCompare(a.date))
}

/** Nadgodziny miesiąca – suma z dni ewidencji. */
export function sumOvertimeMinutes(entries: readonly WorkTimeEntry[]): number {
  return entries.reduce(
    (total, entry) => total + (entry.kind === 'work' ? entry.overtimeMinutes : 0),
    0,
  )
}

/** Brakujące minuty do wymiaru (nie mniej niż 0). */
export function getRemainingMinutes(data: Pick<WorkTimeData, 'summary'>): number {
  return Math.max(0, data.summary.normMinutes - data.summary.workedMinutes)
}

/** Opis kafelka „Nadgodziny”: „2 lis · do odbioru lub wypłaty”. */
function describeOvertime(entries: readonly WorkTimeEntry[]): string {
  const days = sortTimesheet(entries).filter(
    (entry) => entry.kind === 'work' && entry.overtimeMinutes > 0,
  )
  if (days.length === 0) return 'brak nadgodzin w tym miesiącu'
  const when = days.length === 1 ? formatErpShortDate(days[0]!.date) : formatErpDays(days.length)
  return joinErpMeta(when, 'do odbioru lub wypłaty')
}

export function getWorkTimeKpis(data: WorkTimeData): ErpKpiItem[] {
  const { summary } = data
  const pending = summary.pendingCorrections
  return [
    {
      id: 'worked',
      label: `Przepracowano w ${formatErpMonthLocative(data.month)}`,
      value: formatErpDuration(summary.workedMinutes),
      description: `z ${formatErpDuration(summary.normToDateMinutes)} wymiaru do dziś`,
      tone: 'blue',
    },
    {
      id: 'remaining',
      label: 'Pozostało do wymiaru',
      value: formatErpDuration(getRemainingMinutes(data)),
      description: `${formatErpWorkdays(summary.remainingWorkdays)} do końca miesiąca`,
      tone: 'violet',
    },
    {
      id: 'overtime',
      label: 'Nadgodziny',
      value: formatErpDuration(sumOvertimeMinutes(data.timesheet)),
      description: describeOvertime(data.timesheet),
      tone: 'amber',
    },
    {
      id: 'corrections',
      label: 'Wnioski o korektę',
      value: String(pending),
      description:
        pending === 0 ? 'brak oczekujących' : `${pending} ${pluralizePl(pending, PENDING_FORMS)}`,
      tone: 'green',
    },
  ]
}

export function getWorkTimeMonthSummary(data: WorkTimeData): WorkTimeMonthSummary {
  const { workedMinutes, normMinutes } = data.summary
  const progressPercent =
    normMinutes > 0 ? Math.min(100, Math.round((workedMinutes / normMinutes) * 1000) / 10) : 0
  return {
    workedMinutes,
    normMinutes,
    workedLabel: formatErpDuration(workedMinutes),
    normLabel: formatErpDuration(normMinutes),
    progressPercent,
    stats: [
      { id: 'norm', label: 'Wymiar miesiąca', value: formatErpDuration(normMinutes) },
      {
        id: 'overtime',
        label: 'Nadgodziny',
        value: formatErpDuration(sumOvertimeMinutes(data.timesheet)),
      },
      {
        id: 'remaining',
        label: 'Pozostało do wymiaru',
        value: formatErpDuration(getRemainingMinutes(data)),
      },
    ],
  }
}

/** Dane „Czasu pracy” → model widoku (teksty i „dziś” liczone względem `asOf`). */
export function toWorkTimeViewModel(data: WorkTimeData): WorkTimeViewModel {
  const asOf = parseISO(data.asOf)
  return {
    timesheetTitle: `Ewidencja – ${formatErpMonth(data.month, true)}`,
    kpis: getWorkTimeKpis(data),
    rows: sortTimesheet(data.timesheet).map((entry) => toWorkTimeRow(entry, asOf)),
    week: {
      days: toWeekChartDays(data.workWeek.days, asOf),
      normMinutes: data.workWeek.normMinutes,
    },
    monthSummary: getWorkTimeMonthSummary(data),
  }
}

/* ── Eksport „Pobierz zestawienie” (CSV po stronie klienta) ── */

const CSV_HEADER = ['Data', 'Wejście', 'Wyjście', 'Przerwa', 'Czas pracy', 'Status'] as const

/** Pole CSV: cudzysłowy, gdy zawiera separator, cudzysłów lub nową linię; neutralizacja formuł. */
export function toCsvField(value: string): string {
  // Wartości zaczynające się od =, +, -, @, tabulatora lub CR arkusz mógłby uznać za formułę
  // (CSV injection, OWASP) – poprzedzamy je apostrofem.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[;"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/**
 * Zestawienie ewidencji jako CSV (separator „;” – domyślny dla polskiego Excela, CRLF).
 * Daty ISO, czasy `H:mm`, status jak w tabeli.
 */
export function toWorkTimeCsv(data: WorkTimeData): string {
  const rows = sortTimesheet(data.timesheet)
    .reverse()
    .map((entry) => {
      const row = toWorkTimeRow(entry, parseISO(data.asOf))
      const empty = (value: string) => (value === WORK_TIME_EMPTY_CELL ? '' : value)
      return [
        entry.date,
        empty(row.clockIn),
        empty(row.clockOut),
        empty(row.breakLabel),
        empty(row.workedLabel),
        row.status,
      ]
    })
  return [CSV_HEADER, ...rows].map((row) => row.map(toCsvField).join(';')).join('\r\n')
}

export function getWorkTimeCsvFileName(month: string): string {
  return `ewidencja-czasu-pracy-${month}.csv`
}
