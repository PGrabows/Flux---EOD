import axios from 'axios'

/**
 * Wspólny klient HTTP. Moduły w `features/<nazwa>/api` korzystają z tej instancji,
 * zamiast wywoływać axios bezpośrednio w komponentach.
 *
 * Sesja jest w ciasteczku HttpOnly (`withCredentials`) – klient nie widzi tokenu sesji.
 */
export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  withCredentials: true,
  headers: { Accept: 'application/json' },
})

/** Nagłówek z tokenem CSRF (synchronizer token z sesji – `POST /auth/login`, `GET /auth/me`). */
export const CSRF_HEADER = 'X-CSRF-Token'

const STATE_CHANGING_METHODS = new Set(['post', 'put', 'patch', 'delete'])

// Token CSRF bieżącej sesji – tylko w pamięci (nie w localStorage/sessionStorage). Ustawia go
// magazyn sesji (`features/auth`) po zalogowaniu/odczycie sesji i czyści przy jej końcu.
let csrfToken: string | null = null

export function setCsrfToken(token: string | null): void {
  csrfToken = token || null
}

http.interceptors.request.use((config) => {
  if (csrfToken && STATE_CHANGING_METHODS.has(config.method?.toLowerCase() ?? 'get')) {
    config.headers.set(CSRF_HEADER, csrfToken)
  }
  return config
})
