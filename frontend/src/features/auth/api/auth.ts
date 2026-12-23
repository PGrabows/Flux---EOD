import { isAxiosError } from 'axios'

import { getApiErrorCode } from '@/api/errors'
import { http } from '@/api/http'

import { createMockSession } from '../mocks/session'
import { type AuthSession, authSessionSchema } from '../schemas'

/**
 * Dane logowania. Pole `remember` nie jest wysyłane – backend je ignoruje (decyzja D1
 * w `docs/AUTH_BACKEND_PLAN.md`), a formularz nie pokazuje „Zapamiętaj mnie”.
 */
export interface LoginPayload {
  username: string
  password: string
}

/** Odpowiedź `POST /api/auth/login` – ta sama co `GET /api/auth/me`. */
export type LoginResponse = AuthSession

/** Rodzaj błędu logowania rozpoznawany przez formularz. */
export type LoginErrorKind =
  | 'invalid-credentials'
  /** Chwilowa blokada (423 `account_temporarily_locked`, 429 `too_many_requests`) – odliczanie. */
  | 'temporarily-locked'
  /** Trwała blokada konta (423 `account_locked`) – tylko administrator może odblokować. */
  | 'account-locked'
  | 'account-inactive'
  /** 403 `csrf_failed` – żądanie odrzucone (np. zły `Origin`, błąd konfiguracji). */
  | 'request-rejected'
  /** 422 `validation_error` – dane w niepoprawnym formacie. */
  | 'invalid-request'
  | 'unknown'

export interface LoginError {
  kind: LoginErrorKind
  /** Czas blokady w sekundach (nagłówek `Retry-After`), jeśli backend go podał. */
  retryAfterSeconds?: number
}

function parseRetryAfter(value: unknown): number | undefined {
  const seconds = Number(value)
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined
}

/** Mapuje błąd `POST /api/auth/login` na rodzaj błędu formularza (po `error.code` z body). */
export function toLoginError(error: unknown): LoginError {
  if (!isAxiosError(error) || !error.response) return { kind: 'unknown' }

  const { status, headers } = error.response
  const code = getApiErrorCode(error)

  if (status === 401 && code === 'invalid_credentials') return { kind: 'invalid-credentials' }
  // 429 bez względu na kod: także odpowiedź `limit_req` z nginx (bez body w formacie API).
  if ((status === 423 && code === 'account_temporarily_locked') || status === 429) {
    return {
      kind: 'temporarily-locked',
      retryAfterSeconds: parseRetryAfter(headers['retry-after']),
    }
  }
  if (status === 423 && code === 'account_locked') return { kind: 'account-locked' }
  if (status === 403 && code === 'account_inactive') return { kind: 'account-inactive' }
  if (status === 403 && code === 'csrf_failed') return { kind: 'request-rejected' }
  if (status === 422) return { kind: 'invalid-request' }
  return { kind: 'unknown' }
}

export async function login(payload: LoginPayload): Promise<LoginResponse> {
  // Build demo (statyczny podgląd bez backendu): dowolne dane logują przykładowego
  // użytkownika. Warunek inline na stałej z buildu – w buildzie produkcyjnym gałąź znika.
  if (import.meta.env.VITE_DEMO_MODE === 'true') return createMockSession()

  const { data } = await http.post<unknown>('/auth/login', payload)
  return authSessionSchema.parse(data)
}

/**
 * Bieżąca sesja (`GET /api/auth/me`) – start SPA i odczyt tokenu CSRF po przeładowaniu.
 * 401 (`not_authenticated` / `session_expired`) jest zwracany jako błąd – obsługuje go
 * magazyn sesji.
 */
export async function fetchCurrentSession(): Promise<AuthSession> {
  const { data } = await http.get<unknown>('/auth/me')
  return authSessionSchema.parse(data)
}

/** `POST /api/auth/logout` – unieważnia sesję i czyści ciasteczko (wymaga `X-CSRF-Token`). */
export async function logoutRequest(): Promise<void> {
  if (import.meta.env.VITE_DEMO_MODE === 'true') return
  await http.post('/auth/logout')
}
