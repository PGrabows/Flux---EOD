import { z } from 'zod'

import {
  ERP_DATE_RANGE_ERROR,
  erpIdSchema,
  erpIsoDateSchema,
  erpIsoDateTimeSchema,
  erpRequestCategorySchema,
  erpRequestNumberSchema,
  erpRequestStatusSchema,
  erpTitleSchema,
  isErpDateRangeValid,
} from '../schemas'

const shortTextSchema = z.string().min(1).max(120)

/**
 * Czego dotyczy wniosek (kolumna „Dotyczy”): okres nieobecności (`period` – zakres dat
 * i liczba dni roboczych) albo opis tekstowy (`text` – np. „Adres zamieszkania” /
 * „2 pola do zmiany”).
 */
export const requestSubjectSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('period'),
      from: erpIsoDateSchema,
      to: erpIsoDateSchema,
      workdays: z.number().int().min(1).max(366),
    })
    .refine(isErpDateRangeValid, ERP_DATE_RANGE_ERROR),
  z.object({
    kind: z.literal('text'),
    title: shortTextSchema,
    detail: shortTextSchema.nullable().default(null),
  }),
])

/** Wniosek na liście „Lista wniosków”. */
export const requestSchema = z.object({
  id: erpIdSchema,
  number: erpRequestNumberSchema,
  title: erpTitleSchema,
  category: erpRequestCategorySchema,
  status: erpRequestStatusSchema,
  subject: requestSubjectSchema,
  /** Ostatnia zmiana (data i godzina, czas lokalny). */
  updatedAt: erpIsoDateTimeSchema,
})

export const requestsDataSchema = z.object({
  /** Chwila serwera (spójnie z Pulpitem). */
  asOf: erpIsoDateTimeSchema,
  requests: z
    .array(requestSchema)
    .max(1000)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, {
      message: 'Zduplikowany identyfikator wniosku',
    }),
})
