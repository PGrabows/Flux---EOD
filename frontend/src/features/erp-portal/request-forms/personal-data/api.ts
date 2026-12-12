import { useQuery } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import { erpQueryKey } from '../../query'
import rawPersonalDataForm from './mocks/personal-data-form.json'
import { type PersonalDataFormContext, personalDataFormContextSchema } from './schemas'

export const erpPersonalDataFormQueryKey = erpQueryKey('request-forms', 'personal-data')

/**
 * Dane formularza „Zmiana danych osobowych” – dane demo walidowane schematem (źródło
 * niezaufane). Obecne dane = „Moje dane” (test spójności w `__tests__`).
 *
 * TODO(ERP API): `GET /erp/me/requests/forms/personal-data` → rodzaje zmiany (z wymaganiem
 * dokumentu), słownik krajów, obecne dane pracownika (rachunek zamaskowany przez serwer),
 * kroki obiegu i teksty panelu. Alternatywnie obecne dane z `GET /erp/me/profile`.
 */
export async function fetchPersonalDataFormContext(): Promise<PersonalDataFormContext> {
  return personalDataFormContextSchema.parse(rawPersonalDataForm)
}

export function usePersonalDataFormContextQuery() {
  return useQuery({
    queryKey: erpPersonalDataFormQueryKey,
    queryFn: fetchPersonalDataFormContext,
    retry: shouldRetryQuery,
  })
}
