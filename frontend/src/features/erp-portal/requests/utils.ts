import { format, parseISO } from 'date-fns'

import { pluralizePl } from '@/lib/format'
import { normalizeForSearch, SEARCH_LOCALE } from '@/lib/search'

import {
  ERP_REQUEST_CATEGORY_LABELS,
  ERP_REQUEST_STATUS_LABELS,
  ERP_REQUEST_STATUS_TONES,
} from '../constants'
import { formatErpDate, formatErpDateRange, formatErpWorkdays } from '../utils/format'
import { REQUEST_SORT_OPTIONS } from './constants'
import type {
  ErpRequest,
  RequestFilterCriteria,
  RequestRow,
  RequestsData,
  RequestSort,
  RequestSubject,
} from './types'

/** „38 wniosków”, „1 wniosek”, „3 wnioski”. */
export function formatRequestCount(count: number): string {
  return `${count} ${pluralizePl(count, ['wniosek', 'wnioski', 'wniosków'])}`
}

/** Dwie linie kolumny „Dotyczy”. */
export function formatRequestSubject(subject: RequestSubject): {
  title: string
  detail: string | null
} {
  if (subject.kind === 'period') {
    return {
      title: formatErpDateRange(subject.from, subject.to),
      detail: formatErpWorkdays(subject.workdays),
    }
  }
  return { title: subject.title, detail: subject.detail }
}

export function toRequestRow(request: ErpRequest): RequestRow {
  const subject = formatRequestSubject(request.subject)
  return {
    id: request.id,
    number: request.number,
    title: request.title,
    category: request.category,
    categoryLabel: ERP_REQUEST_CATEGORY_LABELS[request.category],
    status: request.status,
    statusLabel: ERP_REQUEST_STATUS_LABELS[request.status],
    statusTone: ERP_REQUEST_STATUS_TONES[request.status],
    subjectTitle: subject.title,
    subjectDetail: subject.detail,
    updatedAt: request.updatedAt,
    updatedDate: formatErpDate(request.updatedAt),
    updatedTime: format(parseISO(request.updatedAt), 'HH:mm'),
  }
}

export function toRequestRows(data: RequestsData): RequestRow[] {
  return data.requests.map(toRequestRow)
}

/**
 * Filtruje wnioski: fraza w nazwie lub numerze (bez diakrytyków i wielkości liter),
 * kategorie i statusy – w obrębie grupy OR, między grupami AND. Puste kryterium nie zawęża.
 */
export function filterRequests(
  rows: readonly RequestRow[],
  rawQuery: string,
  criteria: RequestFilterCriteria,
): RequestRow[] {
  const query = normalizeForSearch(rawQuery)
  const { categories, statuses } = criteria
  return rows.filter((row) => {
    if (categories.length > 0 && !categories.includes(row.category)) return false
    if (statuses.length > 0 && !statuses.includes(row.status)) return false
    if (!query) return true
    return (
      normalizeForSearch(row.title).includes(query) ||
      normalizeForSearch(row.number).includes(query)
    )
  })
}

/** Sortuje kopię listy (stabilnie); remisy nazw rozstrzyga data – od najnowszych. */
export function sortRequests(rows: readonly RequestRow[], sort: RequestSort): RequestRow[] {
  const factor = sort.direction === 'asc' ? 1 : -1
  const timestamps = new Map(rows.map((row) => [row.id, parseISO(row.updatedAt).getTime()]))
  const byDate = (a: RequestRow, b: RequestRow) => timestamps.get(a.id)! - timestamps.get(b.id)!

  return [...rows].sort((a, b) => {
    if (sort.key === 'updatedAt') return factor * byDate(a, b)
    const byTitle = a.title.localeCompare(b.title, SEARCH_LOCALE, { sensitivity: 'base' })
    return byTitle !== 0 ? factor * byTitle : -byDate(a, b)
  })
}

/** `updatedAt:desc` → `{ key, direction }`; nieznana wartość → `null`. */
export function parseRequestSortValue(value: unknown): RequestSort | null {
  const option = REQUEST_SORT_OPTIONS.find((item) => item.value === value)
  if (!option) return null
  const [key, direction] = option.value.split(':') as [RequestSort['key'], RequestSort['direction']]
  return { key, direction }
}

export function toRequestSortValue(sort: RequestSort): string {
  return `${sort.key}:${sort.direction}`
}
