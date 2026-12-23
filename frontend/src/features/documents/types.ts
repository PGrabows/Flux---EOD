import type { z } from 'zod'

import type {
  attachmentMimeTypeSchema,
  currencySchema,
  documentAttachmentSchema,
  documentCommentSchema,
  documentDetailsExtraSchema,
  documentDetailsSchema,
  documentFilterCriteriaSchema,
  documentFinanceSchema,
  documentHistoryEntrySchema,
  documentListItemSchema,
  documentPartyRoleSchema,
  documentPartySchema,
  documentStatusSchema,
  documentSubtypeSchema,
  documentTabSchema,
  documentTypeSchema,
  workflowStepKindSchema,
  workflowStepSchema,
  workflowStepStateSchema,
} from './schemas'

export type DocumentStatus = z.infer<typeof documentStatusSchema>
export type DocumentType = z.infer<typeof documentTypeSchema>
export type DocumentSubtype = z.infer<typeof documentSubtypeSchema>
export type Currency = z.infer<typeof currencySchema>
export type DocumentListItem = z.infer<typeof documentListItemSchema>

export type DocumentTab = z.infer<typeof documentTabSchema>
export type WorkflowStepKind = z.infer<typeof workflowStepKindSchema>
export type WorkflowStepState = z.infer<typeof workflowStepStateSchema>
export type WorkflowStep = z.infer<typeof workflowStepSchema>
export type DocumentPartyRole = z.infer<typeof documentPartyRoleSchema>
export type DocumentParty = z.infer<typeof documentPartySchema>
export type DocumentFinance = z.infer<typeof documentFinanceSchema>
export type AttachmentMimeType = z.infer<typeof attachmentMimeTypeSchema>
export type DocumentAttachment = z.infer<typeof documentAttachmentSchema>
export type DocumentComment = z.infer<typeof documentCommentSchema>
export type DocumentHistoryEntry = z.infer<typeof documentHistoryEntrySchema>
/** Pola szczegółów spoza wiersza listy (rekord mocka szczegółów). */
export type DocumentDetailsExtra = z.infer<typeof documentDetailsExtraSchema>
/** Pełne szczegóły dokumentu (wiersz listy + pola szczegółów). */
export type DocumentDetails = z.infer<typeof documentDetailsSchema>

export type SortDirection = 'asc' | 'desc'

/** Kryteria z panelu filtrów. Puste wartości (`null`, `''`, `[]`) nie zawężają listy. */
export type DocumentFilterCriteria = z.infer<typeof documentFilterCriteriaSchema>

export interface DocumentFilters extends DocumentFilterCriteria {
  query: string
}

export type ActiveFilterChip =
  | { id: string; kind: 'status'; value: DocumentStatus; label: string }
  | {
      id: string
      kind: 'type' | 'subtype' | 'registeredAt' | 'recipient' | 'contractor' | 'value'
      label: string
    }

/** Odpowiedź listy: jedna strona wyników i liczba wszystkich pasujących dokumentów. */
export interface DocumentPage {
  items: DocumentListItem[]
  total: number
}

/** Dane panelu filtrów z całego zakresu użytkownika (niezależne od zastosowanych filtrów). */
export interface DocumentFacets {
  statuses: Record<DocumentStatus, number>
  recipients: { id: string; name: string }[]
}

export interface FilterOption<T extends string = string> {
  value: T
  label: string
}

/** Numer strony albo wielokropek w miejscu pominiętych stron (wspólna paginacja list). */
export type { PaginationItem } from '@/lib/pagination'

/** Budżet do wyboru w formularzu – kwoty w PLN (P2). */
export interface BudgetOption {
  code: string
  name: string
  limit: number
  /** Pozostało do dyspozycji przed rejestracją (może być ujemne). */
  remaining: number
}
