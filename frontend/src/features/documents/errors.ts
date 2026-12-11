/**
 * Błąd akcji na dokumencie (mock). Po przejściu na API kody odpowiadają odpowiedziom serwera:
 * `not-found` – 404 (lub 403 bez zdradzania istnienia), `invalid-state` – 409 (np. etap już
 * zatwierdzony przez kogoś innego), `validation` – 422.
 */
export type DocumentActionErrorCode = 'not-found' | 'invalid-state' | 'validation'

const DEFAULT_MESSAGES: Record<DocumentActionErrorCode, string> = {
  'not-found': 'Nie znaleziono dokumentu.',
  'invalid-state': 'Tej akcji nie można wykonać na dokumencie w obecnym stanie.',
  validation: 'Wprowadzone dane są niepoprawne.',
}

export class DocumentActionError extends Error {
  readonly code: DocumentActionErrorCode

  constructor(code: DocumentActionErrorCode, message = DEFAULT_MESSAGES[code]) {
    super(message)
    this.name = 'DocumentActionError'
    this.code = code
  }
}
