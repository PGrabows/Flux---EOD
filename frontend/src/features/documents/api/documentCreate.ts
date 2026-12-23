import { useQuery } from '@tanstack/vue-query'

import { http } from '@/api/http'
import { shouldRetryQuery } from '@/api/retry'

import {
  apiDocumentDetailsSchema,
  contractorResponseSchema,
  formDictionariesSchema,
} from '../apiSchemas'
import type { DocumentFormValues } from '../documentFormSchema'
import { createMockDocument, getMockDictionaries } from '../mocks/documentCreate'
import type { BudgetOption, DocumentDetails } from '../types'
import type { ContractorEntry } from '../utils/contractors'
import type { AttachmentDraft, RecipientEntry } from '../utils/documentCreate'
import { toDocumentPayload } from '../utils/documentForm'

/*
 * Słowniki formularza i rejestracja dokumentu. Numer, autora, datę rejestracji, kwoty pochodne
 * i status ustala serwer; pliki wysyła się potem osobno (`./attachments`).
 */

export interface DocumentFormDictionaries {
  recipients: RecipientEntry[]
  contractors: ContractorEntry[]
}

export const documentFormDictionariesQueryKey = ['documents', 'form-dictionaries'] as const

export async function fetchDocumentFormDictionaries(
  signal?: AbortSignal,
): Promise<DocumentFormDictionaries> {
  if (import.meta.env.VITE_DEMO_MODE === 'true') return getMockDictionaries()
  const { data } = await http.get<unknown>('/documents/form-dictionaries', { signal })
  return formDictionariesSchema.parse(data)
}

export function useDocumentFormDictionariesQuery() {
  return useQuery({
    queryKey: documentFormDictionariesQueryKey,
    queryFn: ({ signal }) => fetchDocumentFormDictionaries(signal),
    retry: shouldRetryQuery,
  })
}

export interface CreateDocumentInput {
  values: DocumentFormValues
  contractors: readonly ContractorEntry[]
  /** Tylko demo: metadane plików i stan budżetu zapisywane razem z rekordem. */
  attachments: readonly AttachmentDraft[]
  budget: BudgetOption | null
}

export async function createDocument(input: CreateDocumentInput): Promise<DocumentDetails> {
  if (import.meta.env.VITE_DEMO_MODE === 'true') return createMockDocument(input)
  const { data } = await http.post<unknown>(
    '/documents',
    toDocumentPayload(input.values, input.contractors),
  )
  return apiDocumentDetailsSchema.parse(data)
}

/** Dodaje firmę do słownika; 409 `already_exists`, gdy NIP (albo nazwa bez NIP) już w nim jest. */
export async function createContractor(input: {
  name: string
  nip: string | null
}): Promise<ContractorEntry> {
  const { data } = await http.post<unknown>('/contractors', input)
  return contractorResponseSchema.parse(data)
}
