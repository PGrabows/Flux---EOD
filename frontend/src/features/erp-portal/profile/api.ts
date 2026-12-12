import { useQuery } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import { erpQueryKey } from '../query'
import rawProfile from './mocks/profile.json'
import { profileDataSchema } from './schemas'
import type { ProfileData } from './types'

export const erpProfileQueryKey = erpQueryKey('profile')

/**
 * Dane „Moje dane” – dane demo (fikcyjne) walidowane schematem.
 *
 * TODO(ERP API): zastąpić lokalny JSON wywołaniem API (np. `http.get('/erp/me/profile')`).
 * Serwer zwraca wyłącznie dane zalogowanego pracownika, a PESEL i numer rachunku –
 * już zamaskowane (maskowanie po stronie klienta byłoby tylko prezentacyjne).
 */
export async function fetchErpProfile(): Promise<ProfileData> {
  return profileDataSchema.parse(rawProfile)
}

export function useErpProfileQuery() {
  return useQuery({
    queryKey: erpProfileQueryKey,
    queryFn: fetchErpProfile,
    retry: shouldRetryQuery,
  })
}
