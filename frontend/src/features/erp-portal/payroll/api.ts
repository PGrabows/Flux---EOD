import { useQuery } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import { erpQueryKey } from '../query'
import rawPayroll from './mocks/payroll.json'
import { payrollDataSchema } from './schemas'
import type { PayrollData } from './types'

export const erpPayrollQueryKey = erpQueryKey('payroll')

/**
 * Wynagrodzenia pracownika – dane demo walidowane schematem (źródło traktujemy jako
 * niezaufane; schemat sprawdza też, że brutto/netto zgadzają się ze składnikami).
 *
 * TODO(ERP API): zastąpić lokalny JSON wywołaniem API (np. `http.get('/erp/me/payroll')`).
 * Dane płacowe są wrażliwe – zakres (tylko własne paski) wymusza serwer.
 */
export async function fetchErpPayroll(): Promise<PayrollData> {
  return payrollDataSchema.parse(rawPayroll)
}

export function useErpPayrollQuery() {
  return useQuery({
    queryKey: erpPayrollQueryKey,
    queryFn: fetchErpPayroll,
    retry: shouldRetryQuery,
  })
}
