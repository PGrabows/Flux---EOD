import { z } from 'zod'

import { erpRequestCategorySchema, erpRequestFormTypeSchema, erpTitleSchema } from '../schemas'

/** Krok obsługi wniosku po złożeniu (etykiety: `REQUEST_PROCESS_KIND_LABELS`). */
export const requestProcessKindSchema = z.enum(['approval', 'fulfilment', 'notification', 'review'])

/** Kto obsługuje wniosek (etykiety: `REQUEST_PROCESS_ACTOR_LABELS`). */
export const requestProcessActorSchema = z.enum([
  'supervisor',
  'hr',
  'bhp-inspector',
  'ideabox-committee',
])

/**
 * Orientacyjny czas obsługi: liczba dni (`days` – „ok. 2 dni”), ten sam dzień, natychmiast
 * albo cykl miesięczny (IdeaBox).
 */
export const requestProcessSlaSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('days'), days: z.number().int().min(1).max(90) }),
  z.object({ kind: z.literal('same-day') }),
  z.object({ kind: z.literal('immediate') }),
  z.object({ kind: z.literal('monthly-cycle') }),
])

/** Ścieżka obsługi wniosku – linia „Akceptacja: przełożony · ok. 1 dzień” na karcie. */
export const requestProcessSchema = z.object({
  kind: requestProcessKindSchema,
  actor: requestProcessActorSchema,
  sla: requestProcessSlaSchema,
})

/**
 * Rodzaj wniosku w katalogu „Nowy wniosek”. `type` – formularz (segment trasy
 * `erp-request-form`), `category` – kategoria wniosku (grupa w katalogu, chip filtra, kolor
 * kafelka).
 */
export const requestCatalogItemSchema = z.object({
  type: erpRequestFormTypeSchema,
  category: erpRequestCategorySchema,
  title: erpTitleSchema,
  description: z.string().min(1).max(300),
  process: requestProcessSchema,
})

/**
 * Koperta odpowiedzi katalogu – pozycje walidowane osobno (`parseRequestCatalog`), żeby jeden
 * nieznany rodzaj (np. nowy formularz po stronie serwera) nie wyłączał całego katalogu.
 */
export const requestCatalogEnvelopeSchema = z.object({
  items: z.array(z.unknown()).max(100),
})

/** Katalog po odfiltrowaniu niepoprawnych pozycji – rodzaje muszą być unikalne. */
export const requestCatalogDataSchema = z.object({
  items: z
    .array(requestCatalogItemSchema)
    .max(100)
    .refine((items) => new Set(items.map((item) => item.type)).size === items.length, {
      message: 'Zduplikowany rodzaj wniosku',
    }),
})
