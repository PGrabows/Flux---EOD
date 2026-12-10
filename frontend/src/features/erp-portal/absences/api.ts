import { useQuery } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import { erpQueryKey } from '../query'
import rawAbsences from './mocks/absences.json'
import { absencesDataSchema } from './schemas'
import type { AbsencesData } from './types'

export const erpAbsencesQueryKey = erpQueryKey('absences')

/**
 * Nieobecności pracownika: saldo urlopu, nieobecności (zaplanowane i historia) oraz dni
 * ustawowo wolne – dane demo walidowane schematem (źródło traktujemy jako niezaufane).
 *
 * TODO(ERP API): zastąpić lokalny JSON wywołaniem API (np. `http.get('/erp/me/absences')`).
 * Saldo urlopu liczy serwer (kadry); zakres danych wynika z uprawnień sprawdzanych na serwerze.
 */
export async function fetchErpAbsences(): Promise<AbsencesData> {
  return absencesDataSchema.parse(rawAbsences)
}

export function useErpAbsencesQuery() {
  return useQuery({
    queryKey: erpAbsencesQueryKey,
    queryFn: fetchErpAbsences,
    retry: shouldRetryQuery,
  })
}
