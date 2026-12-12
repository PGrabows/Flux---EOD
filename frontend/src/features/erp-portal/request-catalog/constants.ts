import type { ErpRequestCategory } from '../schemas'
import type { ErpTone } from '../types'
import type {
  RequestCatalogFilter,
  RequestCatalogGroupId,
  RequestProcessActor,
  RequestProcessKind,
} from './types'

/** Grupy katalogu w kolejności z Figmy. */
export const REQUEST_CATALOG_GROUP_ORDER = [
  'leave',
  'hr',
  'bhp-ideabox',
] as const satisfies readonly RequestCatalogGroupId[]

export const REQUEST_CATALOG_GROUP_TITLES: Record<RequestCatalogGroupId, string> = {
  leave: 'Urlopy i nieobecności',
  hr: 'Dane osobowe i informacje kadrowe',
  'bhp-ideabox': 'BHP i IdeaBox',
}

/** Grupa katalogu wg kategorii wniosku – każda kategoria należy do dokładnie jednej grupy. */
export const REQUEST_CATALOG_CATEGORY_GROUPS: Record<ErpRequestCategory, RequestCatalogGroupId> = {
  leave: 'leave',
  'personal-data': 'hr',
  hr: 'hr',
  bhp: 'bhp-ideabox',
  ideabox: 'bhp-ideabox',
}

/**
 * Kolor kafelka karty wg kategorii (Figma „Request Type Card”: Urlop – niebieski, Kadry –
 * fioletowy, BHP – bursztynowy, IdeaBox – zielony). W grupie „BHP i IdeaBox” kolory się różnią,
 * dlatego mapa jest per kategoria, nie per grupa. Inna niż `ERP_REQUEST_CATEGORY_TONES` (Pulpit).
 */
export const REQUEST_CATALOG_TILE_TONES: Record<ErpRequestCategory, ErpTone> = {
  leave: 'blue',
  'personal-data': 'violet',
  hr: 'violet',
  bhp: 'amber',
  ideabox: 'green',
}

/** Chipy filtra w kolejności z Figmy; `categories: null` – bez zawężania. */
export const REQUEST_CATALOG_FILTERS: readonly {
  value: RequestCatalogFilter
  label: string
  categories: readonly ErpRequestCategory[] | null
}[] = [
  { value: 'all', label: 'Wszystkie', categories: null },
  { value: 'leave', label: 'Urlopy', categories: ['leave'] },
  { value: 'hr', label: 'Kadry', categories: ['personal-data', 'hr'] },
  { value: 'bhp', label: 'BHP', categories: ['bhp'] },
  { value: 'ideabox', label: 'IdeaBox', categories: ['ideabox'] },
]

export const DEFAULT_REQUEST_CATALOG_FILTER: RequestCatalogFilter = 'all'

export const REQUEST_PROCESS_KIND_LABELS: Record<RequestProcessKind, string> = {
  approval: 'Akceptacja',
  fulfilment: 'Realizacja',
  notification: 'Powiadomienie',
  review: 'Ocena',
}

export const REQUEST_PROCESS_ACTOR_LABELS: Record<RequestProcessActor, string> = {
  supervisor: 'przełożony',
  hr: 'HR',
  'bhp-inspector': 'inspektor BHP',
  'ideabox-committee': 'komisja IdeaBox',
}
