import { isAxiosError } from 'axios'

/**
 * Kod błędu ze wspólnego formatu błędów API:
 * `{ "error": { "code": "…", "message": "…", "details": … } }`.
 * Zwraca `undefined`, gdy odpowiedzi brak albo ma inny kształt.
 */
export function getApiErrorCode(error: unknown): string | undefined {
  if (!isAxiosError(error)) return undefined
  const body: unknown = error.response?.data
  if (typeof body !== 'object' || body === null || !('error' in body)) return undefined
  const details: unknown = body.error
  if (typeof details !== 'object' || details === null || !('code' in details)) return undefined
  return typeof details.code === 'string' ? details.code : undefined
}
