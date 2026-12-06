import rawDetails from './document-details.json'
import rawDocuments from './documents.json'

/**
 * Magazyn danych demo dokumentów w pamięci – akcje (akceptacja, odrzucenie, komentarz)
 * działają do przeładowania strony. Rekordy są kopiowane leniwie (`structuredClone`), więc
 * zaimportowane JSON-y nigdy nie są modyfikowane; każdy zapis podmienia rekord na nowy obiekt.
 *
 * Dane są niezaufane – warstwa API waliduje je schematami Zod przy każdym odczycie.
 *
 * TODO(Faza 3): usunąć razem z mockami po podłączeniu API dokumentów.
 */

/**
 * Autor akcji w wersji demonstracyjnej (mock zalogowanego użytkownika).
 * TODO(Faza 3): autora akcji, datę i wpis historii ustala serwer na podstawie sesji.
 */
export const DEMO_ACTOR_NAME = 'Jan Kowalski'

interface MockRecord {
  id: string
}

let documents: unknown[] | null = null
let details: Map<string, unknown> | null = null

function idOf(record: unknown): string | null {
  if (typeof record !== 'object' || record === null) return null
  const { id } = record as Partial<MockRecord>
  return typeof id === 'string' ? id : null
}

function ensureLoaded(): { documents: unknown[]; details: Map<string, unknown> } {
  if (documents === null || details === null) {
    documents = structuredClone(rawDocuments) as unknown[]
    details = new Map()
    for (const record of structuredClone(rawDetails) as unknown[]) {
      const id = idOf(record)
      if (id !== null) details.set(id, record)
    }
  }
  return { documents, details }
}

/** Surowe wiersze listy (do walidacji schematem w warstwie API). */
export function getMockDocuments(): readonly unknown[] {
  return ensureLoaded().documents
}

/** Surowy rekord szczegółów (pola spoza wiersza listy) albo `undefined`. */
export function getMockDetailsRecord(id: string): unknown {
  return ensureLoaded().details.get(id)
}

/** Zapis po akcji: podmienia wiersz listy i rekord szczegółów (nowe obiekty, bez mutacji). */
export function replaceMockDocument(item: MockRecord, extra: MockRecord): void {
  const store = ensureLoaded()
  documents = store.documents.map((document) =>
    idOf(document) === item.id ? structuredClone(item) : document,
  )
  details = new Map(store.details).set(extra.id, structuredClone(extra))
}

/** Przywraca dane początkowe – tylko dla testów. */
export function resetDocumentMockStore(): void {
  documents = null
  details = null
}
