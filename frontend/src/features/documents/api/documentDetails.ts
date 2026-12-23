import { isAxiosError } from 'axios'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, type MaybeRefOrGetter, toValue } from 'vue'

import { http } from '@/api/http'
import { shouldRetryQuery } from '@/api/retry'

import { apiDocumentDetailsSchema, apiDocumentHistorySchema } from '../apiSchemas'
import { DocumentActionError } from '../errors'
import {
  DEMO_ACTOR_NAME,
  getMockDetailsRecord,
  getMockDocuments,
  replaceMockDocument,
} from '../mocks/documentStore'
import {
  commentBodySchema,
  documentDetailsExtraSchema,
  documentDetailsSchema,
  documentIdSchema,
  documentListItemBaseSchema,
  rejectReasonSchema,
} from '../schemas'
import type { DocumentAttachment, DocumentDetails, DocumentHistoryEntry } from '../types'
import { toHistoryEntry } from '../utils/history'
import { applyApproval, applyRejection, appendComment, getCurrentStep } from '../utils/workflow'
import { documentsQueryKey } from './documents'

/*
 * Szczegóły, historia i załączniki z API; w buildzie demo – z magazynu w pamięci
 * (`mocks/documentStore`).
 *
 * Akcje obiegu i komentarze działają tylko w demo (poza nim widok je ukrywa).
 * TODO(obieg): kontrakty REST (serwer egzekwuje uprawnienia, łańcuch akceptacji i zapisuje
 * audit log – bez treści komentarzy/powodów w logu technicznym):
 * - `POST /documents/:id/approve`      body `{ stepId }` → 200 szczegóły | 403 | 404 | 409;
 * - `POST /documents/:id/reject`       body `{ stepId, reason }` → 200 | 403 | 404 | 409 | 422;
 *   `stepId` = bieżący etap widziany w UI (optimistic concurrency): gdy na serwerze bieżący
 *   jest inny etap (ktoś już zdecydował, podwójne kliknięcie) → 409 i odświeżenie widoku;
 * - `POST /documents/:id/comments`     body `{ body }`   → 201 szczegóły/komentarz | 403 | 404 | 422.
 * Autora akcji i czas ustala serwer na podstawie sesji (nie klient).
 */

export function documentDetailsQueryKey(id: string) {
  return ['documents', 'details', id] as const
}

export function documentHistoryQueryKey(id: string) {
  return [...documentDetailsQueryKey(id), 'history'] as const
}

/** Id z trasy w postaci kanonicznej – `/documents/DOC-00183` działa jak `/documents/doc-00183`. */
export function normalizeDocumentId(id: string): string {
  return id.trim().toLowerCase()
}

/** Szczegóły z magazynu demo, walidowane schematem; `null`, gdy id jest złe lub nie istnieje. */
function loadDocumentDetails(id: string): DocumentDetails | null {
  const normalized = normalizeDocumentId(id)
  if (!documentIdSchema.safeParse(normalized).success) return null
  const item = getMockDocuments().find(
    (document) =>
      typeof document === 'object' &&
      document !== null &&
      (document as { id?: unknown }).id === normalized,
  )
  const extra = getMockDetailsRecord(normalized)
  if (item === undefined || extra === undefined) return null
  const result = documentDetailsSchema.safeParse({ ...item, ...(extra as object) })
  if (!result.success) {
    if (import.meta.env.DEV) {
      console.warn('fetchDocumentDetails: niepoprawne dane dokumentu', result.error.issues)
    }
    throw result.error
  }
  return result.data
}

/**
 * Szczegóły dokumentu; `null`, gdy id jest niepoprawne, dokument nie istnieje albo użytkownik
 * nie ma dostępu (404/403) – widok tego nie rozróżnia, więc nie zdradza istnienia dokumentu.
 */
export async function fetchDocumentDetails(
  id: string,
  signal?: AbortSignal,
): Promise<DocumentDetails | null> {
  if (import.meta.env.VITE_DEMO_MODE === 'true') return loadDocumentDetails(id)
  const normalized = normalizeDocumentId(id)
  if (!documentIdSchema.safeParse(normalized).success) return null
  try {
    const { data } = await http.get<unknown>(`/documents/${normalized}`, { signal })
    return apiDocumentDetailsSchema.parse(data)
  } catch (error) {
    if (isAxiosError(error) && [403, 404].includes(error.response?.status ?? 0)) return null
    throw error
  }
}

/** Historia dokumentu od najnowszego wpisu (wymaga `workflow:history:view`). */
export async function fetchDocumentHistory(
  id: string,
  signal?: AbortSignal,
): Promise<DocumentHistoryEntry[]> {
  if (import.meta.env.VITE_DEMO_MODE === 'true') return loadDocumentDetails(id)?.history ?? []
  const { data } = await http.get<unknown>(`/documents/${id}/history`, { signal })
  return apiDocumentHistorySchema.parse(data).items.map(toHistoryEntry)
}

/** Adres podglądu w przeglądarce (`<img>`, nowa karta); sesję przesyła ciasteczko. */
export function attachmentPreviewUrl(documentId: string, attachmentId: string): string {
  return http.getUri({ url: `/documents/${documentId}/attachments/${attachmentId}/preview` })
}

export async function fetchAttachmentFile(
  documentId: string,
  { id }: Pick<DocumentAttachment, 'id'>,
): Promise<Blob> {
  const { data } = await http.get<Blob>(`/documents/${documentId}/attachments/${id}/download`, {
    responseType: 'blob',
  })
  return data
}

/** Zapis wyniku akcji w magazynie demo (rozdzielenie na wiersz listy i pola szczegółów). */
function saveDocumentDetails(details: DocumentDetails): DocumentDetails {
  const validated = documentDetailsSchema.parse(details)
  replaceMockDocument(
    documentListItemBaseSchema.parse(validated),
    documentDetailsExtraSchema.parse(validated),
  )
  return validated
}

/** Akcje bez backendu. Warunek wprost przy użyciu, żeby build produkcyjny nie zawierał makiet. */
function unavailable(): never {
  throw new DocumentActionError('invalid-state')
}

function requireDocument(id: string): DocumentDetails {
  const details = loadDocumentDetails(id)
  if (details === null) throw new DocumentActionError('not-found')
  return details
}

/** Komunikat konfliktu – etap rozstrzygnięty w międzyczasie (inna osoba, podwójne kliknięcie). */
export const STALE_STEP_MESSAGE =
  'Etap obiegu został już rozstrzygnięty. Widok został odświeżony – sprawdź aktualny stan.'

/** Optimistic concurrency: decyzja dotyczy etapu widzianego w UI, a nie „aktualnego” w magazynie. */
function requireDecisionOn(id: string, stepId: string): DocumentDetails {
  const details = requireDocument(id)
  if (getCurrentStep(details.workflow)?.id !== stepId) {
    throw new DocumentActionError('invalid-state', STALE_STEP_MESSAGE)
  }
  return details
}

export interface ApproveDocumentInput {
  id: string
  /** Bieżący etap widziany w UI. */
  stepId: string
}

export async function approveDocument({
  id,
  stepId,
}: ApproveDocumentInput): Promise<DocumentDetails> {
  if (import.meta.env.VITE_DEMO_MODE !== 'true') return unavailable()
  return saveDocumentDetails(
    applyApproval(requireDecisionOn(id, stepId), DEMO_ACTOR_NAME, new Date()),
  )
}

export interface RejectDocumentInput {
  id: string
  /** Bieżący etap widziany w UI. */
  stepId: string
  reason: string
}

export async function rejectDocument({
  id,
  stepId,
  reason,
}: RejectDocumentInput): Promise<DocumentDetails> {
  if (import.meta.env.VITE_DEMO_MODE !== 'true') return unavailable()
  const parsed = rejectReasonSchema.safeParse(reason)
  if (!parsed.success) {
    throw new DocumentActionError('validation', parsed.error.issues[0]?.message)
  }
  return saveDocumentDetails(
    applyRejection(requireDecisionOn(id, stepId), DEMO_ACTOR_NAME, parsed.data, new Date()),
  )
}

export interface AddDocumentCommentInput {
  id: string
  body: string
}

export async function addDocumentComment({
  id,
  body,
}: AddDocumentCommentInput): Promise<DocumentDetails> {
  if (import.meta.env.VITE_DEMO_MODE !== 'true') return unavailable()
  const parsed = commentBodySchema.safeParse(body)
  if (!parsed.success) {
    throw new DocumentActionError('validation', parsed.error.issues[0]?.message)
  }
  return saveDocumentDetails(
    appendComment(requireDocument(id), DEMO_ACTOR_NAME, parsed.data, new Date()),
  )
}

export function useDocumentDetailsQuery(id: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => documentDetailsQueryKey(normalizeDocumentId(toValue(id)))),
    queryFn: ({ queryKey, signal }) => fetchDocumentDetails(queryKey[2], signal),
    retry: shouldRetryQuery,
  })
}

export function useDocumentHistoryQuery(
  id: MaybeRefOrGetter<string>,
  enabled: MaybeRefOrGetter<boolean>,
) {
  return useQuery({
    queryKey: computed(() => documentHistoryQueryKey(toValue(id))),
    queryFn: ({ queryKey, signal }) => fetchDocumentHistory(queryKey[2], signal),
    enabled: () => toValue(enabled),
    retry: shouldRetryQuery,
  })
}

/**
 * Po akcji: świeże szczegóły w cache i odświeżenie listy (status, data modyfikacji).
 * Po błędzie (np. 409/404) odświeżamy szczegóły – widok pokaże aktualny stan dokumentu.
 */
function useDocumentActionMutation<TInput extends { id: string }>(
  action: (input: TInput) => Promise<DocumentDetails>,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: action,
    onSuccess: async (details) => {
      queryClient.setQueryData(documentDetailsQueryKey(details.id), details)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: documentsQueryKey }),
        queryClient.invalidateQueries({ queryKey: documentHistoryQueryKey(details.id) }),
      ])
    },
    onError: async (_error, input) => {
      await queryClient.invalidateQueries({
        queryKey: documentDetailsQueryKey(normalizeDocumentId(input.id)),
      })
    },
  })
}

export function useApproveDocumentMutation() {
  return useDocumentActionMutation(approveDocument)
}

export function useRejectDocumentMutation() {
  return useDocumentActionMutation(rejectDocument)
}

export function useAddDocumentCommentMutation() {
  return useDocumentActionMutation(addDocumentComment)
}
