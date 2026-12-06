import { isAxiosError } from 'axios'

const MAX_RETRIES = 3

/**
 * Wspólna polityka ponawiania zapytań TanStack Query (`retry`).
 *
 * Ponawiamy tylko błędy przejściowe: brak odpowiedzi (sieć) i 5xx – do 3 prób. Błędów 4xx
 * oraz błędów walidacji danych (np. ZodError) nie ponawiamy – nie znikną same.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (!isAxiosError(error)) return false
  const status = error.response?.status
  if (status !== undefined && status < 500) return false
  return failureCount < MAX_RETRIES
}
