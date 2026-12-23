import { paginate } from '@/lib/pagination'

import { documentListSchema } from '../schemas'
import type {
  DocumentFacets,
  DocumentFilters,
  DocumentListItem,
  DocumentPage,
  SortDirection,
} from '../types'
import { countByStatus, filterDocuments, getRecipients, sortDocuments } from '../utils/documentList'
import { getMockDocuments } from './documentStore'

/* Zapytania listy na danych demo (`build:demo`, bez backendu) – odpowiednik `/api/documents`. */

export function loadMockDocuments(): DocumentListItem[] {
  return documentListSchema.parse(getMockDocuments())
}

export function queryMockDocuments(
  filters: DocumentFilters,
  direction: SortDirection,
  page: number,
  pageSize: number,
): DocumentPage {
  const matching = sortDocuments(filterDocuments(loadMockDocuments(), filters), direction)
  return { items: paginate(matching, page, pageSize), total: matching.length }
}

export function countMockDocuments(filters: DocumentFilters): number {
  return filterDocuments(loadMockDocuments(), filters).length
}

export function getMockFacets(): DocumentFacets {
  const documents = loadMockDocuments()
  return { statuses: countByStatus(documents), recipients: getRecipients(documents) }
}
