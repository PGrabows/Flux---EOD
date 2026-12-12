import { useQuery } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import rawEmployee from '../../mocks/employee.json'
import { erpQueryKey } from '../../query'
import rawBhpAlertForm from './mocks/bhp-alert-form.json'
import { type BhpAlertFormContext, bhpAlertFormContextSchema } from './schemas'

export const erpBhpAlertFormQueryKey = erpQueryKey('request-forms', 'bhp-alert')

/**
 * Dane formularza „Alert BHP” – dane demo walidowane schematem (źródło niezaufane).
 * Zgłaszający = zalogowany pracownik – wspólne `mocks/employee.json`.
 *
 * TODO(ERP API): `GET /erp/me/requests/forms/bhp-alert` → chwila serwera (`asOf`),
 * zgłaszający, słowniki rodzajów zdarzeń i obszarów zakładu, lista pracowników (wyszukiwarka
 * po stronie serwera przy dużej liczbie osób), opisy/czasy reakcji priorytetów, numery
 * alarmowe zakładu i kroki obsługi alertu.
 */
export async function fetchBhpAlertFormContext(): Promise<BhpAlertFormContext> {
  return bhpAlertFormContextSchema.parse({ ...rawBhpAlertForm, reporter: rawEmployee })
}

export function useBhpAlertFormContextQuery() {
  return useQuery({
    queryKey: erpBhpAlertFormQueryKey,
    queryFn: fetchBhpAlertFormContext,
    retry: shouldRetryQuery,
  })
}
