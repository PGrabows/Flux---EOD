import type { z } from 'zod'

import type { ErpRequestCategory, ErpRequestStatus } from '../schemas'
import type { ErpTone } from '../types'
import type { requestSchema, requestsDataSchema, requestSubjectSchema } from './schemas'

export type RequestsData = z.infer<typeof requestsDataSchema>
export type ErpRequest = z.infer<typeof requestSchema>
export type RequestSubject = z.infer<typeof requestSubjectSchema>

/** Wiersz listy wniosków gotowy do wyświetlenia (surowe pola do filtrów i sortowania). */
export interface RequestRow {
  id: string
  number: string
  title: string
  category: ErpRequestCategory
  /** „Urlop”, „Dane osobowe”… */
  categoryLabel: string
  status: ErpRequestStatus
  /** „Do akceptacji”, „Zaakceptowany”… */
  statusLabel: string
  statusTone: ErpTone
  /** Kolumna „Dotyczy”: „3–9 gru 2026” / „5 dni roboczych”. */
  subjectTitle: string
  subjectDetail: string | null
  /** ISO – atrybut `datetime` i sortowanie. */
  updatedAt: string
  /** „10 lis 2026”. */
  updatedDate: string
  /** „08:41”. */
  updatedTime: string
}

/** Kolumna sortowania listy wniosków. */
export type RequestSortKey = 'updatedAt' | 'title'
export type RequestSortDirection = 'asc' | 'desc'

export interface RequestSort {
  key: RequestSortKey
  direction: RequestSortDirection
}

/** Kryteria filtrów (pusta lista – bez zawężania). */
export interface RequestFilterCriteria {
  categories: ErpRequestCategory[]
  statuses: ErpRequestStatus[]
}
