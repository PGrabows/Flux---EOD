import rawDetails from './document-details.json'
import rawDocuments from './documents.json'

/**
 * Magazyn danych demo dokumentów w pamięci – akcje (akceptacja, odrzucenie, komentarz)
 * działają do przeładowania strony. Rekordy są kopiowane leniwie (`structuredClone`), więc
 * zaimportowane JSON-y nigdy nie są modyfikowane; każdy zapis podmienia rekord na nowy obiekt.
 *
 * Dane są niezaufane – warstwa API waliduje je schematami Zod przy każdym odczycie.
 */

/**
 * Autor akcji w wersji demonstracyjnej (mock zalogowanego użytkownika).
 */
export const DEMO_ACTOR_NAME = 'Jan Kowalski'
/** Dział autora w wersji demonstracyjnej (autor nowego dokumentu). */
export const DEMO_ACTOR_DEPARTMENT = 'Administracja'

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

/** Nowy dokument: wiersz listy na początek listy i rekord szczegółów (kopie, bez mutacji). */
export function addMockDocument(item: MockRecord, extra: MockRecord): void {
  const store = ensureLoaded()
  documents = [structuredClone(item), ...store.documents]
  details = new Map(store.details).set(extra.id, structuredClone(extra))
}

/** Kolejny wolny identyfikator `doc-NNNNN` (największy numer + 1). */
export function nextMockDocumentId(): string {
  const numbers = ensureLoaded().documents.map((document) =>
    Number(/^doc-(\d{5})$/.exec(idOf(document) ?? '')?.[1] ?? 0),
  )
  return `doc-${String(Math.max(0, ...numbers) + 1).padStart(5, '0')}`
}

/** Kolejny wolny numer `DOC-RRRR-NNNNN` w podanym roku. */
export function nextMockDocumentNumber(year: number): string {
  const numbers = ensureLoaded().documents.map((document) => {
    const { number } = document as { number?: unknown }
    const match = /^DOC-(\d{4})-(\d{5,})$/.exec(String(number))
    return match && Number(match[1]) === year ? Number(match[2]) : 0
  })
  return `DOC-${year}-${String(Math.max(0, ...numbers) + 1).padStart(5, '0')}`
}

/** Przywraca dane początkowe – tylko dla testów. */
export function resetDocumentMockStore(): void {
  documents = null
  details = null
}
