import type { ApiDocumentEvent } from '../apiSchemas'
import type { DocumentHistoryEntry } from '../types'

/** Nazwy pól ze zmian w historii (`changes` w odpowiedzi API). */
const FIELD_LABELS: Record<string, string> = {
  type: 'rodzaj',
  subtype: 'podtyp',
  title: 'tytuł',
  description: 'opis',
  archiveNumber: 'numer archiwalny',
  externalNumber: 'numer wystawcy',
  documentDate: 'data wystawienia',
  recipient: 'odbiorca',
  parties: 'kontrahenci',
  currency: 'waluta',
  netAmount: 'kwota netto',
  vatRate: 'stawka VAT',
  grossAmount: 'kwota brutto',
  paymentDueDate: 'termin płatności',
  poCode: 'numer PO',
  poAmount: 'wartość PO',
  budgetCode: 'budżet',
  budgetNote: 'uzasadnienie przekroczenia budżetu',
}

function describe({ action, changes }: ApiDocumentEvent): string {
  const oldFile = changes?.file?.old
  const newFile = changes?.file?.new
  switch (action) {
    case 'created':
      return 'Zarejestrowano dokument'
    case 'updated': {
      const fields = Object.keys(changes ?? {}).map((field) => FIELD_LABELS[field] ?? field)
      return fields.length > 0 ? `Zmieniono: ${fields.join(', ')}` : 'Zmieniono dokument'
    }
    case 'deleted':
      return 'Usunięto dokument'
    case 'attachment.added':
      return `Dodano załącznik ${newFile}`
    case 'attachment.replaced':
      return newFile === oldFile
        ? `Dodano nową wersję załącznika ${newFile}`
        : `Zastąpiono załącznik ${oldFile} plikiem ${newFile}`
    case 'attachment.deleted':
      return `Usunięto załącznik ${oldFile}`
    default:
      // Nowe zdarzenie serwera nie może ukryć całej historii.
      return 'Zmieniono dokument'
  }
}

/** Zdarzenie z API → wpis zakładki „Historia”. */
export function toHistoryEntry(event: ApiDocumentEvent): DocumentHistoryEntry {
  const { id, at, actor, note } = event
  return { id, at, actor, text: describe(event), note }
}
