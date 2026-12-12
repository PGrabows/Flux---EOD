import { useQuery } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import { erpQueryKey } from '../query'
import rawRequests from './mocks/requests.json'
import { requestsDataSchema } from './schemas'
import type { RequestsData } from './types'

export const erpRequestsQueryKey = erpQueryKey('requests')

/**
 * Wnioski użytkownika – dane demo walidowane schematem (źródło traktujemy jako niezaufane).
 *
 * TODO(ERP API): zastąpić lokalny JSON wywołaniem API (np. `http.get('/erp/me/requests')`),
 * docelowo z wyszukiwaniem, filtrami, sortowaniem i paginacją po stronie serwera. Zakres
 * widocznych wniosków wynika z uprawnień sprawdzanych na serwerze.
 */
export async function fetchErpRequests(): Promise<RequestsData> {
  return requestsDataSchema.parse(rawRequests)
}

export function useErpRequestsQuery() {
  return useQuery({
    queryKey: erpRequestsQueryKey,
    queryFn: fetchErpRequests,
    retry: shouldRetryQuery,
  })
}
