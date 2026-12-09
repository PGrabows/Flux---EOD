import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import { createDocumentFormSchema, type DocumentFormValues } from '../documentFormSchema'
import { DocumentActionError } from '../errors'
import {
  addMockDocument,
  DEMO_ACTOR_DEPARTMENT,
  DEMO_ACTOR_NAME,
  getMockDetailsRecord,
  getMockDocuments,
  nextMockDocumentId,
} from '../mocks/documentStore'
import {
  documentDetailsExtraSchema,
  documentDetailsSchema,
  documentListItemBaseSchema,
  documentListSchema,
  documentPartySchema,
} from '../schemas'
import type { BudgetOption, DocumentDetails } from '../types'
import {
  type AttachmentDraft,
  buildNewDocument,
  type ContractorEntry,
  getContractorDirectory,
  getRecipientDirectory,
  type RecipientEntry,
} from '../utils/documentCreate'
import { documentDetailsQueryKey } from './documentDetails'
import { documentsQueryKey } from './documents'

/*
 * Rejestracja nowego dokumentu – dziś na danych demo w pamięci (`mocks/documentStore`).
 *
 * TODO(Faza 3): kontrakty REST (serwer sprawdza `documents:upload`/`workflow:submit`,
 * waliduje DTO i pliki – rozmiar, rzeczywisty content-type, bezpieczna ścieżka – wylicza
 * kwoty i budżet, uruchamia obieg i zapisuje audit log bez treści dokumentu):
 * - `GET  /documents/form-dictionaries` → 200 `{ recipients, contractors }`;
 * - `POST /documents` (multipart: metadane JSON + pliki) → 201 szczegóły | 403 |
 *   409 (numer zajęty) | 422 (walidacja). Unikalność numeru rozstrzyga serwer.
 */

export interface DocumentFormDictionaries {
  recipients: RecipientEntry[]
  contractors: ContractorEntry[]
  /**
   * Artefakt mocka: numery istniejących dokumentów do kontroli unikalności po stronie klienta.
   * TODO(Faza 3): usunąć `takenNumbers` (stąd i z `DocumentFormContext`) – unikalność
   * rozstrzyga serwer, a odpowiedź 409 mapujemy na błąd pola `number`.
   */
  takenNumbers: string[]
}

export const documentFormDictionariesQueryKey = ['documents', 'form-dictionaries'] as const

/** Słowniki formularza z magazynu demo (dane niezaufane – walidowane schematami). */
export async function fetchDocumentFormDictionaries(): Promise<DocumentFormDictionaries> {
  const documents = documentListSchema.parse(getMockDocuments())
  const parties = documents.flatMap((document) => {
    const record = getMockDetailsRecord(document.id) as { parties?: unknown } | undefined
    const result = documentPartySchema.array().safeParse(record?.parties ?? [])
    return result.success ? result.data : []
  })
  return {
    recipients: getRecipientDirectory(documents),
    contractors: getContractorDirectory(parties),
    takenNumbers: documents.map((document) => document.number),
  }
}

export function useDocumentFormDictionariesQuery() {
  return useQuery({
    queryKey: documentFormDictionariesQueryKey,
    queryFn: fetchDocumentFormDictionaries,
    retry: shouldRetryQuery,
  })
}

export interface CreateDocumentInput {
  values: DocumentFormValues
  attachments: readonly AttachmentDraft[]
  /**
   * Wybrany budżet ze stanem z chwili wypełniania formularza (mock) – `remaining` pochodzi
   * od klienta i nie jest wiarygodne.
   * TODO(Faza 3): klient wysyła tylko `budgetCode`; serwer sam ustala budżet i jego stan
   * po kodzie (limit, pozostała kwota, przekroczenie).
   */
  budget: BudgetOption
}

/** Rejestruje dokument; dane formularza są walidowane ponownie (jak zrobi to serwer). */
export async function createDocument({
  values,
  attachments,
  budget,
}: CreateDocumentInput): Promise<DocumentDetails> {
  const dictionaries = await fetchDocumentFormDictionaries()
  const schema = createDocumentFormSchema({
    recipients: dictionaries.recipients.map((recipient) => recipient.name),
    contractors: dictionaries.contractors.map((contractor) => contractor.name),
    takenNumbers: dictionaries.takenNumbers,
    budgets: [budget],
  })
  const parsed = schema.safeParse(values)
  if (!parsed.success) {
    throw new DocumentActionError('validation', parsed.error.issues[0]?.message)
  }
  const find = <T extends { name: string }>(items: readonly T[], name: string) =>
    items.find((item) => item.name === name)!

  const details = documentDetailsSchema.parse(
    buildNewDocument(parsed.data, {
      id: nextMockDocumentId(),
      now: new Date(),
      actor: { name: DEMO_ACTOR_NAME, department: DEMO_ACTOR_DEPARTMENT },
      recipient: find(dictionaries.recipients, parsed.data.recipient),
      seller: find(dictionaries.contractors, parsed.data.seller),
      buyer: find(dictionaries.contractors, parsed.data.buyer),
      budget,
      attachments,
    }),
  )
  addMockDocument(
    documentListItemBaseSchema.parse(details),
    documentDetailsExtraSchema.parse(details),
  )
  return details
}

/** Po rejestracji: szczegóły w cache, odświeżenie listy i słowników (zajęty numer). */
export function useCreateDocumentMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: createDocument,
    onSuccess: async (details) => {
      queryClient.setQueryData(documentDetailsQueryKey(details.id), details)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: documentsQueryKey }),
        queryClient.invalidateQueries({ queryKey: documentFormDictionariesQueryKey }),
      ])
    },
  })
}
