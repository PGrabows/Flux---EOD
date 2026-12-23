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
import { toContractorEntry } from './utils/contractors'

/*
 * Kształt odpowiedzi `/api/documents` i przekład na modele widoku. Walidujemy to, czego używa
 * interfejs; nowe pola serwera są pomijane i nie psują widoku.
 */

const dateTimeSchema = z.iso.datetime({ offset: true })

const apiPersonSchema = z.object({
  name: z.string().min(1),
  department: z.object({ name: z.string().min(1) }).nullable(),
})

const personSchema = apiPersonSchema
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

const apiFinanceSchema = z.object({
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

const financeSchema = apiFinanceSchema.transform(
  ({ poCode, poAmount, budgetCode, budgetNote, ...amounts }) => ({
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
  }),
)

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
    allowedActions: z.array(z.string()),
  })
  .transform(({ createdAt, allowedActions, ...document }) => ({
    ...document,
    canEdit: allowedActions.includes('edit'),
    registeredDateTime: createdAt,
    workflow: [],
    comments: [],
    history: [],
  }))

/** Te same szczegóły w postaci potrzebnej formularzowi edycji (id osób i kontrahentów, wersja). */
export const editableDocumentSchema = z.object({
  id: z.guid(),
  number: documentListItemBaseSchema.shape.number,
  title: z.string(),
  type: documentListItemBaseSchema.shape.type,
  subtype: documentListItemBaseSchema.shape.subtype,
  description: z.string(),
  archiveNumber: z.string().nullable(),
  externalNumber: z.string().nullable(),
  documentDate: z.iso.date().nullable(),
  recipient: apiPersonSchema.extend({ id: z.string().min(1) }).nullable(),
  finance: apiFinanceSchema.nullable(),
  parties: z.array(documentPartySchema.extend({ contractorId: z.string().nullable() })),
  attachments: z.array(attachmentSchema),
  rowVersion: z.number().int().positive(),
  allowedActions: z.array(z.string()),
})

export type EditableDocument = z.infer<typeof editableDocumentSchema>

const contractorSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  nip: documentPartySchema.shape.nip,
})

export const contractorResponseSchema = contractorSchema.transform(toContractorEntry)

export const formDictionariesSchema = z.object({
  recipients: z.array(
    apiPersonSchema.extend({ id: z.string().min(1) }).transform(({ department, ...person }) => ({
      ...person,
      department: department?.name ?? null,
    })),
  ),
  contractors: z.array(contractorResponseSchema),
})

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
