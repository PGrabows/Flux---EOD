import { useQuery } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import rawWorkWeek from '../mocks/work-week.json'
import { erpQueryKey } from '../query'
import rawWorkTime from './mocks/work-time.json'
import { workTimeDataSchema } from './schemas'
import type { WorkTimeData } from './types'

export const erpWorkTimeQueryKey = erpQueryKey('work-time')

/**
 * Ewidencja czasu pracy zalogowanego pracownika – dane demo walidowane schematem.
 * Tydzień (`workWeek`) – wspólne dane demo z Pulpitem (`../mocks/work-week.json`).
 *
 * TODO(ERP API): zastąpić lokalny JSON wywołaniem API (np.
 * `http.get('/erp/me/work-time', { params: { month } })`). Zakres danych sprawdza serwer.
 */
export async function fetchErpWorkTime(): Promise<WorkTimeData> {
  return workTimeDataSchema.parse({ ...rawWorkTime, workWeek: rawWorkWeek })
}

export function useErpWorkTimeQuery() {
  return useQuery({
    queryKey: erpWorkTimeQueryKey,
    queryFn: fetchErpWorkTime,
    retry: shouldRetryQuery,
  })
}
