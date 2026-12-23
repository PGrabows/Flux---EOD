import { isAxiosError } from 'axios'
import { useQuery } from '@tanstack/vue-query'
import { computed, type MaybeRefOrGetter, toValue } from 'vue'

import { http } from '@/api/http'
import { shouldRetryQuery } from '@/api/retry'

import {
  apiDocumentDetailsSchema,
  type EditableDocument,
  editableDocumentSchema,
} from '../apiSchemas'
import { documentIdSchema } from '../schemas'
import type { DocumentDetails } from '../types'
import type { DocumentPayload } from '../utils/documentForm'
import { documentDetailsQueryKey } from './documentDetails'

/** Dokument do edycji; `null`, gdy nie istnieje albo użytkownik go nie widzi. W demo brak edycji. */
export async function fetchEditableDocument(
  id: string,
  signal?: AbortSignal,
): Promise<EditableDocument | null> {
  if (import.meta.env.VITE_DEMO_MODE === 'true') return null
  if (!documentIdSchema.safeParse(id).success) return null
  try {
    const { data } = await http.get<unknown>(`/documents/${id}`, { signal })
    return editableDocumentSchema.parse(data)
  } catch (error) {
    if (isAxiosError(error) && [403, 404].includes(error.response?.status ?? 0)) return null
    throw error
  }
}

/**
 * Zawsze świeże dane: formularz zapisuje względem wczytanej wersji, więc wersja z cache
 * kończyłaby się niepotrzebnym konfliktem.
 */
export function useEditableDocumentQuery(id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => [...documentDetailsQueryKey(toValue(id)), 'edit'] as const),
    queryFn: ({ queryKey, signal }) => fetchEditableDocument(queryKey[2], signal),
    retry: shouldRetryQuery,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
}

/** Zapis zmienionych pól; 409 `stale_version`, gdy ktoś zapisał dokument po `rowVersion`. */
export async function updateDocument(
  id: string,
  rowVersion: number,
  changes: Partial<DocumentPayload>,
): Promise<DocumentDetails> {
  const { data } = await http.patch<unknown>(`/documents/${id}`, { rowVersion, ...changes })
  return apiDocumentDetailsSchema.parse(data)
}
