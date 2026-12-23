import type { AxiosInstance } from 'axios'
import { isAxiosError } from 'axios'
import type { RouteLocationRaw, Router } from 'vue-router'

import { getApiErrorCode } from '@/api/errors'
import { http } from '@/api/http'

import { useSessionStore } from './stores/session'

/** Wartość `?reason=` ekranu logowania po wygaśnięciu sesji. */
export const SESSION_EXPIRED_REASON = 'session-expired'

const SESSION_ERROR_CODES = new Set(['session_expired', 'not_authenticated'])
// Własne odpowiedzi 401 tych endpointów obsługują formularz, magazyn sesji i wylogowanie.
const IGNORED_URLS = new Set(['/auth/login', '/auth/me', '/auth/logout'])

function loginLocation(redirect: string, expired: boolean): RouteLocationRaw {
  return {
    name: 'login',
    query: expired ? { redirect, reason: SESSION_EXPIRED_REASON } : { redirect },
  }
}

/**
 * Guard UX: trasy z `meta.requiresAuth` wymagają sesji. Przy pierwszej nawigacji odczytuje
 * sesję (`GET /api/auth/me`); bez sesji przekierowuje na `/login?redirect=<ścieżka>`
 * (ekran logowania przyjmuje tylko ścieżki wewnętrzne – `getSafeRedirect`).
 *
 * To nie jest zabezpieczenie – każdą operację autoryzuje serwer.
 */
export function installAuthGuard(router: Router): void {
  router.beforeEach(async (to) => {
    if (!to.matched.some((record) => record.meta.requiresAuth)) return true
    const session = useSessionStore()
    if (await session.ensureLoaded()) return true
    return loginLocation(to.fullPath, session.expired)
  })
}

/**
 * Wygaśnięcie sesji w trakcie pracy: odpowiedź 401 `session_expired` / `not_authenticated`
 * z dowolnego endpointu API kończy sesję w kliencie i przenosi na ekran logowania
 * z komunikatem i powrotem na bieżącą stronę. Zwraca funkcję odinstalowującą.
 */
export function installSessionExpiryHandler(router: Router, client: AxiosInstance = http) {
  const id = client.interceptors.response.use(undefined, (error: unknown) => {
    const session = useSessionStore()
    if (
      isAxiosError(error) &&
      error.response?.status === 401 &&
      !IGNORED_URLS.has(error.config?.url ?? '') &&
      SESSION_ERROR_CODES.has(getApiErrorCode(error) ?? '') &&
      session.isAuthenticated
    ) {
      session.clear({ expired: true })
      const current = router.currentRoute.value
      if (current.name !== 'login') void router.replace(loginLocation(current.fullPath, true))
    }
    return Promise.reject(error)
  })
  return () => client.interceptors.response.eject(id)
}
