import { isAxiosError } from 'axios'

/**
 * Kod błędu ze wspólnego formatu błędów API:
 * `{ "error": { "code": "…", "message": "…", "details": … } }`.
 * Zwraca `undefined`, gdy odpowiedzi brak albo ma inny kształt.
 */
export function getApiErrorCode(error: unknown): string | undefined {
  const details = getErrorBody(error)
  return typeof details?.code === 'string' ? details.code : undefined
}

/** Pola odrzucone przez serwer (422 `validation_error`), np. `finance.poAmount`. */
export function getApiErrorFields(error: unknown): string[] {
  const details = getErrorBody(error)?.details
  if (!Array.isArray(details)) return []
  return details.flatMap((item: unknown) => {
    const field = (item as { field?: unknown } | null)?.field
    return typeof field === 'string' ? [field] : []
  })
}

/**
 * Brak odpowiedzi API (zerwane połączenie, błąd pośrednika 502/504) – nie wiadomo, czy serwer
 * zapisał zmianę, więc nie wolno jej po cichu powtórzyć.
 */
export function isUnknownOutcome(error: unknown): boolean {
  if (!isAxiosError(error)) return false
  return error.response === undefined || [502, 504].includes(error.response.status)
}

function getErrorBody(error: unknown): { code?: unknown; details?: unknown } | undefined {
  if (!isAxiosError(error)) return undefined
  const body: unknown = error.response?.data
  if (typeof body !== 'object' || body === null || !('error' in body)) return undefined
  const details: unknown = body.error
  return typeof details === 'object' && details !== null ? details : undefined
}
