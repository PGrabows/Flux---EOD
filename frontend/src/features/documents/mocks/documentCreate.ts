import type { DocumentFormDictionaries } from '../api/documentCreate'
import { createDocumentFormSchema, type DocumentFormValues } from '../documentFormSchema'
import { DocumentActionError } from '../errors'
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
  getContractorDirectory,
  getRecipientDirectory,
} from '../utils/documentCreate'
import {
  addMockDocument,
  DEMO_ACTOR_DEPARTMENT,
  DEMO_ACTOR_NAME,
  getMockDetailsRecord,
  getMockDocuments,
  nextMockDocumentId,
  nextMockDocumentNumber,
} from './documentStore'

/** Słowniki formularza z magazynu demo (dane niezaufane – walidowane schematami). */
export function getMockDictionaries(): DocumentFormDictionaries {
  const documents = documentListSchema.parse(getMockDocuments())
  const parties = documents.flatMap((document) => {
    const record = getMockDetailsRecord(document.id) as { parties?: unknown } | undefined
    const result = documentPartySchema.array().safeParse(record?.parties ?? [])
    return result.success ? result.data : []
  })
  return {
    recipients: getRecipientDirectory(documents),
    contractors: getContractorDirectory(parties),
  }
}

/** Rejestracja w pamięci przeglądarki; dane są walidowane ponownie, jak robi to serwer. */
export function createMockDocument({
  values,
  attachments,
  budget,
}: {
  values: DocumentFormValues
  attachments: readonly AttachmentDraft[]
  budget: BudgetOption | null
}): DocumentDetails {
  const { recipients, contractors } = getMockDictionaries()
  const parsed = createDocumentFormSchema({
    recipients: recipients.map(({ id }) => id),
    contractors: contractors.map(({ label }) => label),
    budgets: budget ? [budget] : [],
    titleRequired: false,
  }).safeParse(values)
  if (!parsed.success) {
    throw new DocumentActionError('validation', parsed.error.issues[0]?.message)
  }
  const now = new Date()
  const details = documentDetailsSchema.parse(
    buildNewDocument(parsed.data, {
      id: nextMockDocumentId(),
      number: nextMockDocumentNumber(now.getFullYear()),
      now,
      actor: { name: DEMO_ACTOR_NAME, department: DEMO_ACTOR_DEPARTMENT },
      recipient: recipients.find(({ id }) => id === parsed.data.recipient)!,
      seller: contractors.find(({ label }) => label === parsed.data.seller),
      buyer: contractors.find(({ label }) => label === parsed.data.buyer),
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
