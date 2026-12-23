import { z } from 'zod'

import {
  attachmentMimeTypeSchema,
  currencySchema,
  documentFinanceSchema,
  documentListItemBaseSchema,
  documentPartySchema,
  documentStatusSchema,
} from './schemas'
import type { DocumentDetails, DocumentFacets, DocumentListItem, DocumentPage } from './types'

/*
 * Kształt odpowiedzi `/api/documents` i przekład na modele widoku. Walidujemy to, czego używa
 * interfejs; nowe pola serwera są pomijane i nie psują widoku.
 */

const dateTimeSchema = z.iso.datetime({ offset: true })

const personSchema = z
  .object({
    name: z.string().min(1),
    department: z.object({ name: z.string().min(1) }).nullable(),
  })
  .transform(({ name, department }) => ({ name, department: department?.name ?? null }))
  .nullable()

const summaryFields = {
  ...documentListItemBaseSchema.shape,
  id: z.guid(),
  modifiedAt: dateTimeSchema,
  author: personSchema,
  recipient: personSchema,
}

export const documentPageSchema: z.ZodType<DocumentPage> = z.object({
  items: z.array(z.object(summaryFields) satisfies z.ZodType<DocumentListItem>),
  total: z.number().int().nonnegative(),
})

export const documentCountSchema = z
  .object({ total: z.number().int().nonnegative() })
  .transform(({ total }) => total)

export const documentFacetsSchema: z.ZodType<DocumentFacets> = z.object({
  statuses: z.record(documentStatusSchema, z.number().int().nonnegative()),
  recipients: z.array(z.object({ id: z.string().min(1), name: z.string().min(1) })),
})

const { grossAmount, netAmount, vatAmount, vatRate, paymentDueDate } = documentFinanceSchema.shape

const financeSchema = z
  .object({
    currency: currencySchema,
    netAmount,
    vatRate,
    vatAmount,
    grossAmount,
    paymentDueDate,
    poCode: z.string().nullable(),
    poAmount: grossAmount.nullable(),
    budgetCode: z.string().nullable(),
    budgetNote: z.string().nullable(),
  })
  .transform(({ poCode, poAmount, budgetCode, budgetNote, ...amounts }) => ({
    ...amounts,
    purchaseOrder: poCode
      ? {
          code: poCode,
          amount: poAmount,
          // Różnica w groszach – bez błędów zaokrągleń; serwer nie przyjmuje PO niższego niż brutto.
          remaining:
            poAmount === null
              ? null
              : (Math.round(poAmount * 100) - Math.round(amounts.grossAmount * 100)) / 100,
        }
      : null,
    budget: budgetCode
      ? { code: budgetCode, name: null, remainingAfterPosting: null, note: budgetNote }
      : null,
  }))

const attachmentSchema = z.object({
  id: z.guid(),
  fileName: z.string().min(1),
  mimeType: attachmentMimeTypeSchema,
  sizeBytes: z.number().int().positive(),
  uploadedBy: z.string().min(1),
  uploadedAt: dateTimeSchema,
})

/** Obieg i komentarze nie mają jeszcze backendu – widok dostaje puste listy i ukrywa te sekcje. */
export const apiDocumentDetailsSchema: z.ZodType<DocumentDetails> = z
  .object({
    ...summaryFields,
    createdAt: dateTimeSchema,
    description: z.string(),
    archiveNumber: z.string().nullable(),
    externalNumber: z.string().nullable(),
    documentDate: z.iso.date().nullable(),
    finance: financeSchema.nullable(),
    parties: z.array(documentPartySchema),
    attachments: z.array(attachmentSchema),
  })
  .transform(({ createdAt, ...document }) => ({
    ...document,
    registeredDateTime: createdAt,
    workflow: [],
    comments: [],
    history: [],
  }))

export const apiDocumentHistorySchema = z.object({
  items: z.array(
    z.object({
      id: z.string().min(1),
      at: dateTimeSchema,
      actor: z.string().min(1),
      action: z.string(),
      changes: z.record(z.string(), z.object({ old: z.unknown(), new: z.unknown() })).nullable(),
      note: z.string().nullable(),
    }),
  ),
})

export type ApiDocumentEvent = z.infer<typeof apiDocumentHistorySchema>['items'][number]
