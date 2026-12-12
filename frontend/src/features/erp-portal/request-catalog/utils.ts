import { pluralizePl } from '@/lib/format'
import { matchesSearchTerms, splitSearchTerms } from '@/lib/search'

import { erpRequestFormRoute } from '../constants'
import { joinErpMeta } from '../utils/format'
import {
  DEFAULT_REQUEST_CATALOG_FILTER,
  REQUEST_CATALOG_CATEGORY_GROUPS,
  REQUEST_CATALOG_FILTERS,
  REQUEST_CATALOG_GROUP_ORDER,
  REQUEST_CATALOG_GROUP_TITLES,
  REQUEST_CATALOG_TILE_TONES,
  REQUEST_PROCESS_ACTOR_LABELS,
  REQUEST_PROCESS_KIND_LABELS,
} from './constants'
import type {
  RequestCatalogCard,
  RequestCatalogFilter,
  RequestCatalogGroup,
  RequestCatalogItem,
  RequestProcess,
  RequestProcessSla,
} from './types'

/** Liczba wyników dla czytników ekranu: „1 rodzaj wniosku”, „2 rodzaje wniosków”, „5 rodzajów wniosków”. */
export function formatRequestTypeCount(count: number): string {
  if (count === 1) return '1 rodzaj wniosku'
  return `${count} ${pluralizePl(count, ['rodzaj', 'rodzaje', 'rodzajów'])} wniosków`
}

/** „ok. 1 dzień”, „ok. 3 dni”, „tego samego dnia”, „natychmiast”, „cykl miesięczny”. */
export function formatRequestSla(sla: RequestProcessSla): string {
  switch (sla.kind) {
    case 'days':
      return `ok. ${sla.days} ${pluralizePl(sla.days, ['dzień', 'dni', 'dni'])}`
    case 'same-day':
      return 'tego samego dnia'
    case 'immediate':
      return 'natychmiast'
    case 'monthly-cycle':
      return 'cykl miesięczny'
  }
}

/** „Akceptacja: przełożony · ok. 1 dzień”. */
export function formatRequestProcess(process: RequestProcess): string {
  return `${REQUEST_PROCESS_KIND_LABELS[process.kind]}: ${joinErpMeta(
    REQUEST_PROCESS_ACTOR_LABELS[process.actor],
    formatRequestSla(process.sla),
  )}`
}

/**
 * Filtruje katalog: chip kategorii i fraza – każde jej słowo w tytule lub opisie (bez
 * diakrytyków i wielkości liter, białe znaki scalone) – oba warunki naraz.
 */
export function filterRequestCatalog(
  items: readonly RequestCatalogItem[],
  rawQuery: string,
  filter: RequestCatalogFilter,
): RequestCatalogItem[] {
  const terms = splitSearchTerms(rawQuery)
  const categories = REQUEST_CATALOG_FILTERS.find((option) => option.value === filter)?.categories
  return items.filter((item) => {
    if (categories && !categories.includes(item.category)) return false
    return matchesSearchTerms(terms, [item.title, item.description])
  })
}

export function toRequestCatalogCard(item: RequestCatalogItem): RequestCatalogCard {
  return {
    type: item.type,
    title: item.title,
    description: item.description,
    processLabel: formatRequestProcess(item.process),
    tone: REQUEST_CATALOG_TILE_TONES[item.category],
    to: erpRequestFormRoute(item.type),
  }
}

/** Grupuje karty w kolejności grup z Figmy (w grupie – kolejność danych); puste grupy pomija. */
export function groupRequestCatalog(items: readonly RequestCatalogItem[]): RequestCatalogGroup[] {
  return REQUEST_CATALOG_GROUP_ORDER.map((id) => ({
    id,
    title: REQUEST_CATALOG_GROUP_TITLES[id],
    cards: items
      .filter((item) => REQUEST_CATALOG_CATEGORY_GROUPS[item.category] === id)
      .map(toRequestCatalogCard),
  })).filter((group) => group.cards.length > 0)
}

/** Wartość `?category=` → chip; nieznana lub brak → „Wszystkie”. */
export function parseRequestCatalogFilter(value: unknown): RequestCatalogFilter {
  const option = REQUEST_CATALOG_FILTERS.find((item) => item.value === value)
  return option?.value ?? DEFAULT_REQUEST_CATALOG_FILTER
}
