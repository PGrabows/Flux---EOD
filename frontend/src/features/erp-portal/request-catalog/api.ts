import { useQuery } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import { erpQueryKey } from '../query'
import rawCatalog from './mocks/request-catalog.json'
import {
  requestCatalogDataSchema,
  requestCatalogEnvelopeSchema,
  requestCatalogItemSchema,
} from './schemas'
import type { RequestCatalogData, RequestCatalogItem } from './types'

export const erpRequestCatalogQueryKey = erpQueryKey('request-catalog')

/**
 * Katalog rodzajów wniosków – dane demo walidowane schematem (źródło traktujemy jako niezaufane).
 *
 * TODO(ERP API): zastąpić lokalny JSON wywołaniem API (np. `http.get('/erp/request-types')`).
 * Dostępne rodzaje wniosków wynikają z uprawnień i umowy pracownika – filtruje je serwer.
 */
export async function fetchErpRequestCatalog(): Promise<RequestCatalogData> {
  return parseRequestCatalog(rawCatalog)
}

/**
 * Waliduje odpowiedź katalogu tolerancyjnie: niepoprawną kopertę odrzuca w całości, ale
 * nieznane lub niepoprawne pozycje (np. rodzaj, którego klient jeszcze nie zna) tylko pomija
 * (ostrzeżenie w trybie deweloperskim). Unikalność rodzajów – po odfiltrowaniu.
 */
export function parseRequestCatalog(raw: unknown): RequestCatalogData {
  const envelope = requestCatalogEnvelopeSchema.parse(raw)
  const items: RequestCatalogItem[] = []
  envelope.items.forEach((candidate, index) => {
    const result = requestCatalogItemSchema.safeParse(candidate)
    if (result.success) items.push(result.data)
    else if (import.meta.env.DEV) {
      console.warn(`Katalog wniosków: pominięto niepoprawną pozycję #${index}`, result.error.issues)
    }
  })
  return requestCatalogDataSchema.parse({ items })
}

export function useErpRequestCatalogQuery() {
  return useQuery({
    queryKey: erpRequestCatalogQueryKey,
    queryFn: fetchErpRequestCatalog,
    retry: shouldRetryQuery,
  })
}
