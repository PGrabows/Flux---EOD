import { parseISO } from 'date-fns'

import { pluralizePl } from '@/lib/format'

import {
  ERP_ABSENCE_STATUS_TONES,
  ERP_ABSENCE_TYPE_LABELS,
  ERP_REQUEST_CATEGORY_TONES,
  ERP_REQUEST_STATUS_LABELS,
  ERP_REQUEST_STATUS_TONES,
} from '../constants'
import type { ErpKpiItem, ErpListEntry } from '../types'
import {
  formatErpCurrency,
  formatErpDate,
  formatErpDateRange,
  formatErpDays,
  formatErpDuration,
  formatErpLongDate,
  formatErpMonth,
  formatErpMonthLocative,
  formatErpRelativeTime,
  formatErpShortDate,
  formatErpWorkdays,
  joinErpMeta,
} from '../utils/format'
import { toWeekChartDays } from '../utils/workWeek'
import type {
  DashboardAbsence,
  DashboardData,
  DashboardNews,
  DashboardRequest,
  DashboardViewModel,
} from './types'

/** Status dnia ustawowo wolnego na liście nieobecności (Figma). */
export const PUBLIC_HOLIDAY_STATUS = 'Ustawowy'

/** Ile wniosków pokazuje karta „Ostatnie wnioski” (Figma: 3). */
export const RECENT_REQUESTS_LIMIT = 3

const DRAFT_FORMS = ['wersja robocza', 'wersje robocze', 'wersji roboczych'] as const

export function getDashboardKpis(data: DashboardData): ErpKpiItem[] {
  const { leave, workTime, lastPayout, requestsInProgress } = data
  const inProgress = requestsInProgress.awaitingApproval + requestsInProgress.drafts

  return [
    {
      id: 'leave',
      label: 'Dostępny urlop',
      value: formatErpDays(leave.availableDays),
      description: `z ${formatErpDays(leave.entitlementDays)} w ${leave.year} roku`,
      tone: 'blue',
    },
    {
      id: 'work-time',
      label: `Czas pracy w ${formatErpMonthLocative(workTime.month)}`,
      value: formatErpDuration(workTime.workedMinutes),
      // Wymiar od początku miesiąca do dziś (jak „z 64 h wymiaru do dziś” w „Czasie pracy”);
      // tekst Pulpitu wg Figmy.
      description: `z ${formatErpDuration(workTime.normToDateMinutes)} wymiaru czasu pracy`,
      tone: 'violet',
    },
    {
      id: 'payout',
      label: 'Ostatnia wypłata (netto)',
      value: lastPayout ? formatErpCurrency(lastPayout.netMinor, lastPayout.currency) : '—',
      description: lastPayout
        ? `za ${formatErpMonth(lastPayout.period)} · wypłacono ${formatErpShortDate(lastPayout.paidOn)}`
        : 'brak wypłat',
      tone: 'green',
    },
    {
      id: 'requests',
      label: 'Wnioski w toku',
      value: String(inProgress),
      description:
        inProgress === 0
          ? 'brak wniosków w toku'
          : `${requestsInProgress.awaitingApproval} do akceptacji · ${requestsInProgress.drafts} ${pluralizePl(requestsInProgress.drafts, DRAFT_FORMS)}`,
      tone: 'amber',
    },
  ]
}

export function toRequestEntry(request: DashboardRequest): ErpListEntry {
  return {
    id: request.id,
    title: request.title,
    meta: joinErpMeta(request.number, formatErpDate(request.updatedOn)),
    // Kafelek wg kategorii – na Pulpicie Figma różnicuje kolory (lista „Wnioski” – nie).
    tone: ERP_REQUEST_CATEGORY_TONES[request.category],
    status: ERP_REQUEST_STATUS_LABELS[request.status],
    statusTone: ERP_REQUEST_STATUS_TONES[request.status],
  }
}

/**
 * „Ostatnie wnioski”: 3 ostatnio zmienione wnioski z pominięciem wersji roboczych (szkic nie
 * jest jeszcze „złożonym” wnioskiem – jest liczony w KPI „Wnioski w toku”). Serwer może
 * przysłać więcej pozycji – reguła jest egzekwowana także tu.
 */
export function selectRecentRequests(
  requests: readonly DashboardRequest[],
  limit = RECENT_REQUESTS_LIMIT,
): DashboardRequest[] {
  return requests
    .filter((request) => request.status !== 'draft')
    .sort((a, b) => b.updatedOn.localeCompare(a.updatedOn))
    .slice(0, limit)
}

export function toAbsenceEntry(absence: DashboardAbsence): ErpListEntry {
  if (absence.kind === 'public-holiday') {
    return {
      id: absence.id,
      title: `Dzień wolny – ${absence.name}`,
      meta: joinErpMeta(formatErpDate(absence.date), 'dzień ustawowo wolny'),
      tone: 'neutral',
      status: PUBLIC_HOLIDAY_STATUS,
      statusTone: 'neutral',
    }
  }
  return {
    id: absence.id,
    title: ERP_ABSENCE_TYPE_LABELS[absence.type],
    meta: joinErpMeta(
      formatErpDateRange(absence.from, absence.to),
      formatErpWorkdays(absence.workdays),
    ),
    // Figma Pulpitu: kafelek urlopu zawsze niebieski (także „Do akceptacji”), choć zakładka
    // „Nieobecności” koloruje kafelek wg statusu (`getErpAbsenceTone`) – zgodnie z Figmą.
    tone: 'blue',
    status: ERP_REQUEST_STATUS_LABELS[absence.status],
    statusTone: ERP_ABSENCE_STATUS_TONES[absence.status],
  }
}

export function toNewsEntry(news: DashboardNews, asOf: Date): ErpListEntry {
  return {
    id: news.id,
    title: news.title,
    meta: joinErpMeta(formatErpRelativeTime(news.publishedAt, asOf), news.source),
    tone: news.kind === 'alert' ? 'amber' : 'blue',
  }
}

/** Dane Pulpitu → model widoku (teksty i warianty liczone względem `asOf`). */
export function toDashboardViewModel(data: DashboardData): DashboardViewModel {
  const asOf = parseISO(data.asOf)
  return {
    dateLabel: formatErpLongDate(asOf),
    kpis: getDashboardKpis(data),
    recentRequests: selectRecentRequests(data.recentRequests).map(toRequestEntry),
    week: {
      days: toWeekChartDays(data.workWeek.days, asOf),
      normMinutes: data.workWeek.normMinutes,
    },
    upcomingAbsences: data.upcomingAbsences.map(toAbsenceEntry),
    news: data.news.map((item) => toNewsEntry(item, asOf)),
  }
}
