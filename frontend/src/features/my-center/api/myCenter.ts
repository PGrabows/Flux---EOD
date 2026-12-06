import { useQuery } from '@tanstack/vue-query'
import { isAxiosError } from 'axios'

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

const MAX_RETRIES = 3

/**
 * Ponawiamy tylko błędy przejściowe: brak odpowiedzi (sieć) i 5xx – do 3 prób. Błędów 4xx
 * oraz błędów walidacji danych (np. ZodError) nie ponawiamy – nie znikną same.
 */
export function shouldRetryMyCenterQuery(failureCount: number, error: unknown): boolean {
  if (!isAxiosError(error)) return false
  const status = error.response?.status
  if (status !== undefined && status < 500) return false
  return failureCount < MAX_RETRIES
}

export function useMyCenterQuery() {
  return useQuery({
    queryKey: myCenterQueryKey,
    queryFn: fetchMyCenter,
    retry: shouldRetryMyCenterQuery,
  })
}
