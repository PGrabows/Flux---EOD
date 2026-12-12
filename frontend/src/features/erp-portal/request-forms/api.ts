import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { z } from 'zod'

import { erpQueryKey } from '../query'
import type { ErpRequestFormType } from '../request-form-types'
import {
  erpIdSchema,
  erpIsoDateTimeSchema,
  erpRequestNumberSchema,
  erpRequestStatusSchema,
} from '../schemas'

/*
 * Wysyłka formularzy wniosków – dziś mock w pamięci (opóźnienie jak sieć, numer wniosku
 * z licznika). Każdy formularz waliduje swoje wartości schematem przed wysłaniem; tu
 * walidujemy tylko odpowiedź „serwera” (niezaufana).
 *
 * TODO(ERP API): kontrakty REST (serwer sprawdza uprawnienie do rodzaju wniosku, waliduje
 * DTO i pliki – rozmiar, rzeczywisty content-type – liczy dni/saldo i uruchamia obieg):
 * - `POST /erp/me/requests` (multipart: `{ type, values }` JSON + pliki) → 201
 *   `{ id, number, status }` | 403 | 422 (błędy pól);
 * - `PUT  /erp/me/requests/drafts/:id?` (wersja robocza – bez pełnej walidacji) → 200
 *   `{ id, savedAt }`.
 */

/** Prefiks numeru wniosku wg rodzaju formularza (jak w liście Wniosków: WNI, KAD, BHP, IDEA). */
export const ERP_REQUEST_NUMBER_PREFIXES: Record<ErpRequestFormType, string> = {
  leave: 'WNI',
  'on-demand-leave': 'WNI',
  'special-leave': 'WNI',
  'personal-data': 'KAD',
  'emergency-contact': 'KAD',
  'family-member': 'KAD',
  certificate: 'KAD',
  'work-time-correction': 'KAD',
  'bhp-alert': 'BHP',
  ideabox: 'IDEA',
}

export const erpRequestSubmitResultSchema = z.object({
  id: erpIdSchema,
  number: erpRequestNumberSchema,
  status: erpRequestStatusSchema,
})

export const erpRequestDraftResultSchema = z.object({
  id: erpIdSchema,
  savedAt: erpIsoDateTimeSchema,
})

export type ErpRequestSubmitResult = z.infer<typeof erpRequestSubmitResultSchema>
export type ErpRequestDraftResult = z.infer<typeof erpRequestDraftResultSchema>

export interface ErpRequestSubmission<TValues = unknown> {
  type: ErpRequestFormType
  /** Wartości po walidacji schematem formularza (bez plików). */
  values: TValues
  /** Załączniki (strefa uploadu) – wysyłane jako multipart. */
  files?: readonly File[]
}

export interface ErpRequestDraftSubmission<
  TValues = unknown,
> extends ErpRequestSubmission<TValues> {
  /** Id wersji roboczej z poprzedniego zapisu – kolejny zapis ją nadpisuje. */
  draftId?: string | null
}

/** Opóźnienie mocka (jak sieć); w testach – bez czekania. */
const MOCK_LATENCY_MS = import.meta.env.MODE === 'test' ? 0 : 400

function mockLatency() {
  return new Promise<void>((resolve) => setTimeout(resolve, MOCK_LATENCY_MS))
}

/** Ostatnie numery z danych demo listy Wniosków – nowe wnioski dostają kolejne. */
const mockLastNumbers = new Map<string, number>([
  ['WNI', 412],
  ['KAD', 238],
  ['BHP', 57],
  ['IDEA', 19],
])
let mockDraftSeq = 0

/** Chwila zapisu w czasie lokalnym bez strefy (kontrakt API portalu). */
function localNow(): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours(),
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
}

export async function submitErpRequest(
  submission: ErpRequestSubmission,
): Promise<ErpRequestSubmitResult> {
  await mockLatency()
  const prefix = ERP_REQUEST_NUMBER_PREFIXES[submission.type]
  const next = (mockLastNumbers.get(prefix) ?? 0) + 1
  mockLastNumbers.set(prefix, next)
  return erpRequestSubmitResultSchema.parse({
    id: `req-${prefix.toLowerCase()}-${next}`,
    number: `${prefix}-2026-${String(next).padStart(5, '0')}`,
    status: 'awaiting-approval',
  })
}

export async function saveErpRequestDraft(
  submission: ErpRequestDraftSubmission,
): Promise<ErpRequestDraftResult> {
  await mockLatency()
  mockDraftSeq += 1
  return erpRequestDraftResultSchema.parse({
    id: submission.draftId ?? `draft-${submission.type}-${mockDraftSeq}`,
    savedAt: localNow(),
  })
}

/**
 * Punkt wymiany implementacji (mock → HTTP); mutacje wołają funkcje przez ten obiekt, więc
 * testy mogą je podmienić (`vi.spyOn(erpRequestFormsApi, 'submit')`).
 */
export const erpRequestFormsApi = {
  submit: submitErpRequest,
  saveDraft: saveErpRequestDraft,
}

/** Złożenie wniosku; po sukcesie odświeża listę Wniosków i Pulpit (liczniki, ostatnie). */
export function useErpRequestSubmitMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (submission: ErpRequestSubmission) => erpRequestFormsApi.submit(submission),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: erpQueryKey('requests') }),
        queryClient.invalidateQueries({ queryKey: erpQueryKey('dashboard') }),
      ])
    },
  })
}

/** Zapis wersji roboczej; odświeża listę Wniosków (status „Wersja robocza”). */
export function useErpRequestDraftMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (submission: ErpRequestDraftSubmission) => erpRequestFormsApi.saveDraft(submission),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: erpQueryKey('requests') }),
  })
}
