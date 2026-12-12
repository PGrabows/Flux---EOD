import { useQuery } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import rawHolidays from '../../mocks/holidays.json'
import { erpQueryKey } from '../../query'
import rawLeaveForm from './mocks/leave-form.json'
import { type LeaveFormContext, leaveFormContextSchema } from './schemas'

export const erpLeaveFormQueryKey = erpQueryKey('request-forms', 'leave')

/**
 * Dane formularza „Wniosek urlopowy” – dane demo walidowane schematem (źródło niezaufane).
 * Saldo urlopu = Nieobecności (test spójności), dni wolne – wspólne `mocks/holidays.json`.
 *
 * TODO(ERP API): `GET /erp/me/requests/forms/leave` → saldo (kadry), dostępne rodzaje urlopu,
 * zastępcy (np. ten sam dział), przełożony i kroki obiegu, kalendarz dni wolnych zakładu.
 */
export async function fetchLeaveFormContext(): Promise<LeaveFormContext> {
  return leaveFormContextSchema.parse({ ...rawLeaveForm, holidays: rawHolidays })
}

export function useLeaveFormContextQuery() {
  return useQuery({
    queryKey: erpLeaveFormQueryKey,
    queryFn: fetchLeaveFormContext,
    retry: shouldRetryQuery,
  })
}
