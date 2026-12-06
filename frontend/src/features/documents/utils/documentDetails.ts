import { DEFAULT_DOCUMENT_TAB } from '../constants'
import { documentTabSchema } from '../schemas'
import type { DocumentTab } from '../types'

/** Zakładka z parametru `?tab=` – nieznana, pusta lub powtórzona wartość daje „Informacje”. */
export function parseDocumentTab(value: unknown): DocumentTab {
  const result = documentTabSchema.safeParse(value)
  return result.success ? result.data : DEFAULT_DOCUMENT_TAB
}
