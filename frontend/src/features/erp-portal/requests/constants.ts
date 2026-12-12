import { erpRequestCategorySchema, erpRequestStatusSchema } from '../schemas'
import type { RequestSort, RequestSortKey } from './types'

/** Wierszy na stronę (Figma: „Wyświetlanie 1–5 z 38”). */
export const REQUESTS_PAGE_SIZE = 5

/** Kolejność kategorii i statusów w panelu filtrów – jak w enumach schematu. */
export const REQUEST_CATEGORIES = erpRequestCategorySchema.options
export const REQUEST_STATUSES = erpRequestStatusSchema.options

/** Domyślne sortowanie (Figma): ostatnia zmiana, od najnowszych. */
export const DEFAULT_REQUEST_SORT: RequestSort = { key: 'updatedAt', direction: 'desc' }

/** Kierunek przy pierwszym wyborze kolumny: daty od najnowszych, nazwy A–Z. */
export const REQUEST_SORT_DEFAULT_DIRECTION: Record<RequestSortKey, RequestSort['direction']> = {
  updatedAt: 'desc',
  title: 'asc',
}

/** Nazwy kolumn sortowania (etykieta przycisku „Sortuj: …”). */
export const REQUEST_SORT_LABELS: Record<RequestSortKey, string> = {
  updatedAt: 'Ostatnia zmiana',
  title: 'Nazwa',
}

/** Opcje menu sortowania (`key:direction`). */
export const REQUEST_SORT_OPTIONS = [
  { value: 'updatedAt:desc', label: 'Ostatnia zmiana – od najnowszych' },
  { value: 'updatedAt:asc', label: 'Ostatnia zmiana – od najstarszych' },
  { value: 'title:asc', label: 'Nazwa – A–Z' },
  { value: 'title:desc', label: 'Nazwa – Z–A' },
] as const

/** Szerokości kolumn (Figma) – wspólne dla nagłówka i wierszy. */
export const REQUEST_LIST_COLUMNS = {
  icon: 'w-10 shrink-0',
  request: 'w-[250px] shrink-0',
  category: 'w-[124px] shrink-0',
  subject: 'w-[136px] shrink-0',
  updatedAt: 'w-[110px] shrink-0',
  status: 'w-[120px] shrink-0',
  action: 'w-[119px] shrink-0',
} as const
