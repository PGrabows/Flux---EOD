import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isWeekend,
  parseISO,
  startOfWeek,
} from 'date-fns'
import { pl } from 'date-fns/locale'

import { pluralizePl } from '@/lib/format'

import {
  ERP_ABSENCE_STATUS_TONES,
  ERP_ABSENCE_TYPE_LABELS,
  ERP_REQUEST_STATUS_LABELS,
} from '../constants'
import type { ErpRequestStatus } from '../schemas'
import type { ErpKpiItem, ErpListEntry } from '../types'
import {
  capitalizePl,
  ERP_WEEKDAY_SHORT,
  formatErpDateRange,
  formatErpDays,
  formatErpMonth,
  formatErpWorkdays,
  joinErpMeta,
} from '../utils/format'
import { getErpAbsenceTone } from '../utils/status'
import type {
  Absence,
  AbsenceCalendarDay,
  AbsenceCalendarDayKind,
  AbsenceCalendarMonth,
  AbsenceHoliday,
  AbsenceLegendItem,
  AbsencesData,
  AbsencesViewModel,
} from './types'

/** Ile pozycji pokazują karty „Historia nieobecności” i „Najbliższe dni wolne” (Figma: 3). */
export const ABSENCE_HISTORY_LIMIT = 3
export const UPCOMING_HOLIDAYS_LIMIT = 3

/** Tydzień w kalendarzu zaczyna się w poniedziałek (polski kalendarz). */
const WEEK_OPTIONS = { weekStartsOn: 1, locale: pl } as const

/** Statusy „w toku” – na kalendarzu bursztynowe („Urlop (do akceptacji)”). */
const PENDING_STATUSES: readonly ErpRequestStatus[] = ['awaiting-approval', 'in-progress']

const REMAINING_FORMS = ['pozostał', 'pozostały', 'pozostało'] as const

/**
 * Nieobecność „ustalona” – zaakceptowana albo w toku. Tylko takie są na kalendarzu, w KPI
 * „Zaplanowane” i wyznaczają miesiąc startowy kalendarza (wersje robocze i odrzucone – nie).
 */
export function isScheduledAbsence(absence: Pick<Absence, 'status'>): boolean {
  return absence.status === 'approved' || PENDING_STATUSES.includes(absence.status)
}

/** „8 dni roboczych”, „3 dni robocze”; pojedynczy dzień – „1 dzień” (Figma). */
export function formatAbsenceLength(absence: Pick<Absence, 'from' | 'to' | 'workdays'>): string {
  return absence.from === absence.to && absence.workdays === 1
    ? formatErpDays(1)
    : formatErpWorkdays(absence.workdays)
}

/** „pozostały 3 dni”, „pozostał 1 dzień”, „pozostało 0 dni”. */
export function formatRemainingDays(count: number): string {
  return `${pluralizePl(count, REMAINING_FORMS)} ${formatErpDays(count)}`
}

/** Dzień `asOf` jako `yyyy-MM-dd` (porównania dat ISO leksykograficznie). */
function toIsoDay(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

/**
 * Nieobecności bieżące i przyszłe (bez odrzuconych), od najbliższej – lista „Zaplanowane
 * nieobecności” (pokazuje też wersje robocze pracownika).
 */
export function getPlannedAbsences(absences: Absence[], asOfDay: string): Absence[] {
  return absences
    .filter((absence) => absence.to >= asOfDay && absence.status !== 'rejected')
    .sort((a, b) => a.from.localeCompare(b.from))
}

/**
 * Zakończone nieobecności przypadające (choćby częściowo) na dany rok – także przecinające
 * granicę roku, np. 29 gru – 2 sty – bez wersji roboczych, w kolejności z serwera (Figma nie
 * sortuje historii chronologicznie: lip, paź, mar – kolejność ustala API).
 */
export function getAbsenceHistory(absences: Absence[], asOfDay: string, year: number): Absence[] {
  const yearStart = `${year}-01-01`
  const yearEnd = `${year}-12-31`
  return absences.filter(
    (absence) =>
      absence.to < asOfDay &&
      absence.status !== 'draft' &&
      absence.from <= yearEnd &&
      absence.to >= yearStart,
  )
}

/** Najbliższe dni wolne (trwające lub przyszłe), od najbliższego. */
export function getUpcomingHolidays(holidays: AbsenceHoliday[], asOfDay: string): AbsenceHoliday[] {
  return holidays
    .filter((holiday) => holiday.to >= asOfDay)
    .sort((a, b) => a.from.localeCompare(b.from))
}

export function toAbsenceEntry(absence: Absence): ErpListEntry {
  return {
    id: absence.id,
    title: ERP_ABSENCE_TYPE_LABELS[absence.type],
    meta: joinErpMeta(formatErpDateRange(absence.from, absence.to), formatAbsenceLength(absence)),
    tone: getErpAbsenceTone(absence.status),
    status: ERP_REQUEST_STATUS_LABELS[absence.status],
    statusTone: ERP_ABSENCE_STATUS_TONES[absence.status],
  }
}

/** Jeden dzień – „czwartek, 24 gru 2026”; kilka – „25–26 gru 2026”. */
export function toHolidayEntry(holiday: AbsenceHoliday): ErpListEntry {
  return {
    id: holiday.id,
    title: holiday.name,
    meta:
      holiday.from === holiday.to
        ? format(parseISO(holiday.from), 'EEEE, d MMM yyyy', { locale: pl })
        : formatErpDateRange(holiday.from, holiday.to),
    tone: 'neutral',
  }
}

/** KPI; `scheduled` – zaplanowane bez wersji roboczych (`isScheduledAbsence`), od najbliższej. */
export function getAbsencesKpis(data: AbsencesData, scheduled: Absence[]): ErpKpiItem[] {
  const { leave } = data
  const nearest = scheduled[0]
  const plannedWorkdays = scheduled.reduce((sum, absence) => sum + absence.workdays, 0)
  const nearestText = nearest
    ? joinErpMeta(
        formatErpDateRange(nearest.from, nearest.to),
        ERP_REQUEST_STATUS_LABELS[nearest.status].toLocaleLowerCase('pl-PL'),
      )
    : undefined

  return [
    {
      id: 'available',
      label: 'Dostępny urlop',
      value: formatErpDays(leave.availableDays),
      description: `z ${formatErpDays(leave.entitlementDays)} w ${leave.year} roku`,
      tone: 'blue',
    },
    {
      id: 'used',
      label: 'Wykorzystano',
      value: formatErpDays(leave.usedDays),
      description: `urlop wypoczynkowy w ${leave.year}`,
      tone: 'violet',
    },
    {
      id: 'on-demand',
      label: 'Urlop na żądanie',
      value: `${leave.onDemand.usedDays} z ${formatErpDays(leave.onDemand.limitDays)}`,
      description: formatRemainingDays(leave.onDemand.limitDays - leave.onDemand.usedDays),
      tone: 'amber',
    },
    {
      id: 'planned',
      label: 'Zaplanowane',
      value: formatErpDays(plannedWorkdays),
      description: !nearestText
        ? 'brak zaplanowanych nieobecności'
        : scheduled.length === 1
          ? nearestText
          : `najbliższa: ${nearestText}`,
      tone: 'green',
    },
  ]
}

/**
 * Miesiąc otwierany domyślnie: miesiąc najbliższej zaplanowanej nieobecności widocznej na
 * kalendarzu (bez wersji roboczych; pracownik wchodzi tu głównie, by sprawdzić swój urlop),
 * a gdy jej brak – miesiąc `asOf`. Trwająca nieobecność z poprzedniego miesiąca → miesiąc
 * `asOf` (tam jest „dziś”).
 */
export function getInitialCalendarMonth(scheduled: Absence[], asOf: Date): string {
  const asOfMonth = format(asOf, 'yyyy-MM')
  const nearest = scheduled[0]
  if (!nearest) return asOfMonth
  const month = nearest.from.slice(0, 7)
  return month < asOfMonth ? asOfMonth : month
}

/** Przesunięcie miesiąca `yyyy-MM` o `delta` (ujemne – wstecz). */
export function shiftCalendarMonth(month: string, delta: number): string {
  return format(addMonths(parseISO(`${month}-01`), delta), 'yyyy-MM')
}

/** Dane Nieobecności → model widoku (podział względem `asOf`). */
export function toAbsencesViewModel(data: AbsencesData): AbsencesViewModel {
  const asOf = parseISO(data.asOf)
  const asOfDay = toIsoDay(asOf)
  const planned = getPlannedAbsences(data.absences, asOfDay)
  const scheduled = planned.filter(isScheduledAbsence)
  return {
    year: data.leave.year,
    kpis: getAbsencesKpis(data, scheduled),
    planned: planned.map(toAbsenceEntry),
    history: getAbsenceHistory(data.absences, asOfDay, data.leave.year)
      .slice(0, ABSENCE_HISTORY_LIMIT)
      .map(toAbsenceEntry),
    upcomingHolidays: getUpcomingHolidays(data.holidays, asOfDay)
      .slice(0, UPCOMING_HOLIDAYS_LIMIT)
      .map(toHolidayEntry),
    initialMonth: getInitialCalendarMonth(scheduled, asOf),
  }
}

/* ── Kalendarz miesiąca ── */

export const ABSENCE_LEGEND_LABELS: Record<AbsenceLegendItem['kind'], string> = {
  'leave-pending': 'Urlop (do akceptacji)',
  'leave-approved': 'Urlop (zaakceptowany)',
  holiday: 'Dzień wolny / święto',
}

/** Nagłówki kolumn Pn–Nd (kolejność z date-fns): skrót i pełna nazwa dla czytników ekranu. */
export function getCalendarWeekdays(): { short: string; long: string }[] {
  const monday = startOfWeek(new Date(2026, 0, 5), WEEK_OPTIONS)
  return eachDayOfInterval({ start: monday, end: endOfWeek(monday, WEEK_OPTIONS) }).map((day) => ({
    short: ERP_WEEKDAY_SHORT[day.getDay()]!,
    long: format(day, 'EEEE', { locale: pl }),
  }))
}

function findCovering<T extends { from: string; to: string }>(items: T[], iso: string) {
  return items.find((item) => item.from <= iso && iso <= item.to)
}

/**
 * Siatka miesiąca `month` (`yyyy-MM`): pełne tygodnie Pn–Nd z date-fns. Priorytet wyróżnień:
 * święto (także w weekend) > urlop (tylko dni robocze, bez odrzuconych i roboczych) > weekend.
 */
export function buildAbsenceCalendar(
  month: string,
  data: Pick<AbsencesData, 'absences' | 'holidays' | 'asOf'>,
): AbsenceCalendarMonth {
  const monthStart = parseISO(`${month}-01`)
  const asOf = parseISO(data.asOf)
  const calendarAbsences = data.absences.filter(isScheduledAbsence)

  const days = eachDayOfInterval({
    start: startOfWeek(monthStart, WEEK_OPTIONS),
    end: endOfWeek(endOfMonth(monthStart), WEEK_OPTIONS),
  }).map((date): AbsenceCalendarDay => {
    const iso = toIsoDay(date)
    const isOutside = !isSameMonth(date, monthStart)
    const holiday = findCovering(data.holidays, iso)
    const absence = isWeekend(date) || holiday ? undefined : findCovering(calendarAbsences, iso)

    let kind: AbsenceCalendarDayKind = isWeekend(date) ? 'weekend' : 'workday'
    let note: string | undefined
    if (holiday) {
      kind = 'holiday'
      note = holiday.name
    } else if (absence) {
      kind = absence.status === 'approved' ? 'leave-approved' : 'leave-pending'
      note = `${ERP_ABSENCE_TYPE_LABELS[absence.type]} (${ERP_REQUEST_STATUS_LABELS[absence.status].toLocaleLowerCase('pl-PL')})`
    }

    return {
      date: iso,
      dayOfMonth: date.getDate(),
      isOutside,
      isToday: isSameDay(date, asOf),
      // Dni sąsiednich miesięcy tylko wyszarzone (Figma) – bez wyróżnień.
      kind: isOutside ? (isWeekend(date) ? 'weekend' : 'workday') : kind,
      label: [format(date, 'EEEE, d MMMM yyyy', { locale: pl }), isOutside ? undefined : note]
        .filter(Boolean)
        .join(' – '),
      note: isOutside ? undefined : note,
    }
  })

  const weeks: AbsenceCalendarDay[][] = []
  for (let index = 0; index < days.length; index += 7) weeks.push(days.slice(index, index + 7))

  return { month, title: formatCalendarTitle(month), weeks }
}

/** Tytuł kalendarza: `2026-12` → „Grudzień 2026” (bez budowania siatki – np. sąsiednie miesiące). */
export function formatCalendarTitle(month: string): string {
  return capitalizePl(formatErpMonth(month, true))
}

/**
 * Legenda: urlop do akceptacji i dni wolne zawsze (Figma); zaakceptowany urlop – gdy występuje
 * w wyświetlanym miesiącu.
 */
export function getAbsenceLegend(calendar: AbsenceCalendarMonth): AbsenceLegendItem[] {
  const hasApproved = calendar.weeks.some((week) =>
    week.some((day) => day.kind === 'leave-approved'),
  )
  const kinds: AbsenceLegendItem['kind'][] = hasApproved
    ? ['leave-pending', 'leave-approved', 'holiday']
    : ['leave-pending', 'holiday']
  return kinds.map((kind) => ({ kind, label: ABSENCE_LEGEND_LABELS[kind] }))
}
