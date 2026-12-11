import { useQuery } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import rawMyCenter from '../mocks/my-center.json'
import { myCenterDataSchema } from '../schemas'
import type { MyCenterResponse } from '../types'

export const myCenterQueryKey = ['my-center', 'attention'] as const

/**
 * Sprawy wymagające uwagi bieżącego użytkownika – dane demo walidowane schematem
 * (źródło traktujemy jako niezaufane).
 *
 * TODO(Faza 3): zastąpić lokalny JSON wywołaniem API (`http.get('/me/attention')`).
 * Zakres spraw (w tym zastępstwa) musi wynikać z uprawnień sprawdzanych na serwerze.
 */
export async function fetchMyCenter(): Promise<MyCenterResponse> {
  return myCenterDataSchema.parse(rawMyCenter)
}

export function useMyCenterQuery() {
  return useQuery({
    queryKey: myCenterQueryKey,
    queryFn: fetchMyCenter,
    retry: shouldRetryQuery,
  })
}
