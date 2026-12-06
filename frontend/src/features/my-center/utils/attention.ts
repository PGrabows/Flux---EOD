import { parseISO } from 'date-fns'

import { normalizeForSearch } from '@/lib/search'

import {
  ALL_FILTER_LABEL,
  ATTENTION_FILTER_LABELS,
  ATTENTION_TYPE_LABELS,
  ATTENTION_TYPE_SHORT_LABELS,
  ATTENTION_TYPES,
} from '../constants'
import type {
  AttentionFilter,
  AttentionFilterOption,
  AttentionItem,
  AttentionRow,
  AttentionType,
  MyCenterKpis,
} from '../types'
import { formatAttentionMeta, getAttentionTimeInfo } from './format'

/** Wiersz z wyliczonym opisem, etykietą czasu i pilnością (względem `asOf`). */
export function toAttentionRow(item: AttentionItem, asOf: Date): AttentionRow {
  const time = getAttentionTimeInfo(item.timing, asOf)
  return {
    ...item,
    meta: formatAttentionMeta(item),
    timeLabel: time.label,
    timeTone: time.tone,
    timeValue: time.value,
    urgent: time.urgent,
  }
}

export function toAttentionRows(items: readonly AttentionItem[], asOfIso: string): AttentionRow[] {
  const asOf = parseISO(asOfIso)
  return items.map((item) => toAttentionRow(item, asOf))
}

/**
 * Wyszukiwanie po tytule, opisie, metadanych (numer, kontrahent/dział, kwota) i typie –
 * bez wielkości liter i polskich znaków diakrytycznych.
 */
export function searchAttentionRows<T extends AttentionRow>(
  rows: readonly T[],
  query: string,
): T[] {
  const needle = normalizeForSearch(query)
  if (!needle) return [...rows]
  return rows.filter((row) =>
    [row.title, row.description, row.meta, ATTENTION_TYPE_LABELS[row.type]].some((value) =>
      normalizeForSearch(value).includes(needle),
    ),
  )
}

export function filterAttentionRowsByType<T extends Pick<AttentionRow, 'type'>>(
  rows: readonly T[],
  filter: AttentionFilter,
): T[] {
  return filter === 'all' ? [...rows] : rows.filter((row) => row.type === filter)
}

/** Chipy filtrów: „Wszystkie” oraz każdy typ (w kolejności z Figmy) z liczbą spraw. */
export function getAttentionFilterOptions(
  rows: readonly Pick<AttentionRow, 'type'>[],
): AttentionFilterOption[] {
  const counts = new Map<AttentionType, number>()
  for (const row of rows) counts.set(row.type, (counts.get(row.type) ?? 0) + 1)
  return [
    { value: 'all', label: ALL_FILTER_LABEL, count: rows.length },
    ...ATTENTION_TYPES.map((type) => ({
      value: type,
      label: ATTENTION_FILTER_LABELS[type],
      count: counts.get(type) ?? 0,
    })),
  ]
}

export interface AttentionSections<T> {
  urgent: T[]
  other: T[]
}

/**
 * Podział na „Pilne” (termin w ciągu 2 dni, najbliższy termin pierwszy) i „Pozostałe”
 * (kolejność z serwera).
 */
export function splitAttentionSections<T extends AttentionRow>(
  rows: readonly T[],
): AttentionSections<T> {
  const urgent = rows.filter((row) => row.urgent)
  const dueTime = (row: T) => (row.timing.kind === 'due' ? row.timing.date : '')
  urgent.sort((a, b) => dueTime(a).localeCompare(dueTime(b)))
  return { urgent, other: rows.filter((row) => !row.urgent) }
}

/** Wartości kart KPI – zawsze ze wszystkich spraw (filtry i wyszukiwanie zawężają tylko listę). */
export function getMyCenterKpis(rows: readonly AttentionRow[]): MyCenterKpis {
  const urgentRows = rows.filter((row) => row.urgent)
  const urgentTypeSet = new Set(urgentRows.map((row) => row.type))
  const substituted = rows.flatMap((row) => (row.substitution ? [row.substitution] : []))
  return {
    total: rows.length,
    urgent: urgentRows.length,
    urgentTypes: ATTENTION_TYPES.filter((type) => urgentTypeSet.has(type)),
    newMentions: rows.filter((row) => row.type === 'mention' && row.unread).length,
    substitutions: substituted.length,
    substitutedPeople: [...new Set(substituted.map((entry) => entry.personAccusative))],
  }
}

/** „dekretacja, uzupełnienie i płatność” – typy pilnych spraw w podpisie KPI. */
export function formatUrgentTypesCaption(types: readonly AttentionType[]): string {
  const labels = types.map((type) => ATTENTION_TYPE_SHORT_LABELS[type])
  if (labels.length === 0) return 'brak pilnych terminów'
  if (labels.length === 1) return labels[0]!
  return `${labels.slice(0, -1).join(', ')} i ${labels.at(-1)}`
}
