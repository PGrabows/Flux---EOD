import { useQuery } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import rawEmployee from '../../mocks/employee.json'
import { erpQueryKey } from '../../query'
import rawIdeaBoxForm from './mocks/ideabox-form.json'
import { type IdeaBoxFormContext, ideaBoxFormContextSchema } from './schemas'

export const erpIdeaBoxFormQueryKey = erpQueryKey('request-forms', 'ideabox')

/**
 * Dane formularza „IdeaBox” – dane demo walidowane schematem (źródło niezaufane). Autor =
 * zalogowany pracownik – wspólne `mocks/employee.json` (spójność z „Moimi danymi” – test).
 *
 * TODO(ERP API): `GET /erp/me/requests/forms/ideabox` → autor, słowniki (kategorie, osoby
 * i zespoły, efekty), kroki oceny, teksty panelu bocznego.
 */
export async function fetchIdeaBoxFormContext(): Promise<IdeaBoxFormContext> {
  return ideaBoxFormContextSchema.parse({ ...rawIdeaBoxForm, author: rawEmployee })
}

export function useIdeaBoxFormContextQuery() {
  return useQuery({
    queryKey: erpIdeaBoxFormQueryKey,
    queryFn: fetchIdeaBoxFormContext,
    retry: shouldRetryQuery,
  })
}
