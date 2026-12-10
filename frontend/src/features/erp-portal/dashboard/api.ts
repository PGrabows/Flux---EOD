import { useQuery } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import rawWorkWeek from '../mocks/work-week.json'
import { erpQueryKey } from '../query'
import rawDashboard from './mocks/dashboard.json'
import { dashboardDataSchema } from './schemas'
import type { DashboardData } from './types'

export const erpDashboardQueryKey = erpQueryKey('dashboard')

/**
 * Dane Pulpitu Portalu ERP – dane demo walidowane schematem (źródło traktujemy jako
 * niezaufane).
 *
 * TODO(ERP API): zastąpić lokalny JSON wywołaniem API (np. `http.get('/erp/me/dashboard')`).
 * Zakres danych (urlopy, wynagrodzenia) musi wynikać z uprawnień sprawdzanych na serwerze.
 */
export async function fetchErpDashboard(): Promise<DashboardData> {
  // Tydzień pracy – wspólne dane demo z „Czasem pracy” (`../mocks/work-week.json`).
  return dashboardDataSchema.parse({ ...rawDashboard, workWeek: rawWorkWeek })
}

export function useErpDashboardQuery() {
  return useQuery({
    queryKey: erpDashboardQueryKey,
    queryFn: fetchErpDashboard,
    retry: shouldRetryQuery,
  })
}
