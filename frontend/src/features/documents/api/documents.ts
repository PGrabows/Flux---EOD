import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { computed, type MaybeRefOrGetter, toValue } from 'vue'

import { http } from '@/api/http'
import { shouldRetryQuery } from '@/api/retry'

import { documentCountSchema, documentFacetsSchema, documentPageSchema } from '../apiSchemas'
import { DOCUMENTS_PAGE_SIZE } from '../constants'
import { countMockDocuments, getMockFacets, queryMockDocuments } from '../mocks/documentQueries'
import type { DocumentFacets, DocumentFilters, DocumentPage, SortDirection } from '../types'

/*
 * Lista dokumentów, liczniki panelu filtrów i podgląd liczby wyników. Filtry, sortowanie i strony
 * liczy serwer. W buildzie demo (bez backendu) to samo liczą funkcje z `mocks/documentQueries` –
 * warunek inline na stałej z buildu, jak w `features/auth/api/auth.ts`.
 */

/** Wspólny początek kluczy listy, liczników i podglądu – jedna invalidacja odświeża wszystko. */
export const documentsQueryKey = ['documents', 'list'] as const

export interface DocumentListParams {
  filters: DocumentFilters
  sortDirection: SortDirection
  /** Numer strony od 1. */
  page: number
}

/** Kryteria jako parametry `GET /documents`; puste nie są wysyłane. */
export function toFilterParams(filters: DocumentFilters): URLSearchParams {
  const params = new URLSearchParams()
  const add = (name: string, value: string | number | null) => {
    if (value !== null && value !== '') params.append(name, String(value))
  }
  add('q', filters.query.trim())
  for (const status of filters.statuses) add('status', status)
  add('type', filters.type)
  add('subtype', filters.subtype)
  add('registeredFrom', filters.registeredFrom)
  add('registeredTo', filters.registeredTo)
  add('recipientId', filters.recipient?.id ?? null)
  add('contractor', filters.contractorQuery.trim())
  // Sama waluta zawęziłaby listę do dokumentów z kwotą w tej walucie.
  if (filters.valueMin !== null || filters.valueMax !== null) add('currency', filters.currency)
  add('valueMin', filters.valueMin)
  add('valueMax', filters.valueMax)
  return params
}

export async function fetchDocuments(
  { filters, sortDirection, page }: DocumentListParams,
  signal?: AbortSignal,
): Promise<DocumentPage> {
  if (import.meta.env.VITE_DEMO_MODE === 'true') {
    return queryMockDocuments(filters, sortDirection, page, DOCUMENTS_PAGE_SIZE)
  }
  const params = toFilterParams(filters)
  params.append('sort', 'modifiedAt')
  params.append('order', sortDirection)
  params.append('limit', String(DOCUMENTS_PAGE_SIZE))
  params.append('offset', String((page - 1) * DOCUMENTS_PAGE_SIZE))
  const { data } = await http.get<unknown>('/documents', { params, signal })
  return documentPageSchema.parse(data)
}

/** Liczba dokumentów spełniających kryteria (`limit=0` – serwer nie zwraca wierszy). */
export async function fetchDocumentCount(
  filters: DocumentFilters,
  signal?: AbortSignal,
): Promise<number> {
  if (import.meta.env.VITE_DEMO_MODE === 'true') return countMockDocuments(filters)
  const params = toFilterParams(filters)
  params.append('limit', '0')
  const { data } = await http.get<unknown>('/documents', { params, signal })
  return documentCountSchema.parse(data)
}

export async function fetchDocumentFacets(signal?: AbortSignal): Promise<DocumentFacets> {
  if (import.meta.env.VITE_DEMO_MODE === 'true') return getMockFacets()
  const { data } = await http.get<unknown>('/documents/facets', { signal })
  return documentFacetsSchema.parse(data)
}

/** Przy zmianie strony lub filtrów zostają poprzednie wiersze – lista nie miga. */
export function useDocumentsQuery(params: MaybeRefOrGetter<DocumentListParams>) {
  return useQuery({
    queryKey: computed(() => [...documentsQueryKey, 'page', toValue(params)] as const),
    // Parametry z klucza, nie z bieżącego stanu – ponowienie dotyczy tych samych kryteriów.
    queryFn: ({ queryKey, signal }) => fetchDocuments(queryKey[3], signal),
    placeholderData: keepPreviousData,
    retry: shouldRetryQuery,
  })
}

export function useDocumentCountQuery(
  filters: MaybeRefOrGetter<DocumentFilters>,
  enabled: MaybeRefOrGetter<boolean>,
) {
  return useQuery({
    queryKey: computed(() => [...documentsQueryKey, 'count', toValue(filters)] as const),
    queryFn: ({ queryKey, signal }) => fetchDocumentCount(queryKey[3], signal),
    enabled: () => toValue(enabled),
    placeholderData: keepPreviousData,
    retry: shouldRetryQuery,
  })
}

export function useDocumentFacetsQuery(enabled: MaybeRefOrGetter<boolean>) {
  return useQuery({
    queryKey: [...documentsQueryKey, 'facets'] as const,
    queryFn: ({ signal }) => fetchDocumentFacets(signal),
    enabled: () => toValue(enabled),
    retry: shouldRetryQuery,
  })
}
