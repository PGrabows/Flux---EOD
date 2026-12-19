import { isAxiosError } from 'axios'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

import { getApiErrorCode } from '@/api/errors'
import { setCsrfToken } from '@/api/http'

import { fetchCurrentSession } from '../api/auth'
import type { AuthSession } from '../schemas'
import type { CurrentUser } from '../types'
import { toCurrentUser } from '../utils/currentUser'

/**
 * Sesja zalogowanego użytkownika – współdzielona przez router (guard), układy i klienta HTTP.
 *
 * Źródłem prawdy jest serwer (ciasteczko HttpOnly); tu trzymamy tylko kopię odpowiedzi
 * `GET /api/auth/me` / `POST /api/auth/login` potrzebną synchronicznie poza komponentami
 * (guard tras). Token CSRF trafia wyłącznie do pamięci klienta HTTP (`setCsrfToken`),
 * nigdy do localStorage/sessionStorage.
 */
export const useSessionStore = defineStore('auth-session', () => {
  const user = shallowRef<CurrentUser | null>(null)
  const sessionExpiresAt = ref<string | null>(null)
  /** Czy stan sesji jest już znany (po `GET /auth/me`, zalogowaniu albo wylogowaniu). */
  const loaded = ref(false)
  /** Sesja wygasła (401 `session_expired`) – ekran logowania pokazuje komunikat. */
  const expired = ref(false)
  /**
   * Ostatni odczyt sesji się nie udał (sieć, 5xx, nieprawidłowa odpowiedź) – stan sesji
   * nieznany, więc `loaded` zostaje `false` i następna nawigacja ponawia `GET /auth/me`.
   */
  const loadFailed = ref(false)
  let pending: Promise<void> | null = null

  const isAuthenticated = computed(() => user.value !== null)

  function setSession(session: AuthSession): void {
    user.value = toCurrentUser(session)
    sessionExpiresAt.value = session.sessionExpiresAt
    loaded.value = true
    expired.value = false
    loadFailed.value = false
    setCsrfToken(session.csrfToken)
  }

  function clear(options: { expired?: boolean } = {}): void {
    user.value = null
    sessionExpiresAt.value = null
    loaded.value = true
    expired.value = options.expired ?? false
    loadFailed.value = false
    setCsrfToken(null)
  }

  async function load(): Promise<void> {
    // Build demo nie ma backendu – sesja powstaje dopiero po „zalogowaniu” (mock).
    if (import.meta.env.VITE_DEMO_MODE === 'true') return clear()
    try {
      setSession(await fetchCurrentSession())
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 401) {
        // 401 `not_authenticated` → brak sesji; `session_expired` → komunikat o wygaśnięciu.
        clear({ expired: getApiErrorCode(error) === 'session_expired' })
        return
      }
      // Sieć, 5xx, nieprawidłowa odpowiedź: stan nieznany – bez sesji teraz, ponowienie później.
      user.value = null
      sessionExpiresAt.value = null
      expired.value = false
      loadFailed.value = true
      setCsrfToken(null)
    }
  }

  /** Odczytuje sesję z serwera przy pierwszym użyciu (jedno żądanie dla równoległych wywołań). */
  async function ensureLoaded(): Promise<boolean> {
    if (!loaded.value) {
      pending ??= load().finally(() => {
        pending = null
      })
      await pending
    }
    return isAuthenticated.value
  }

  return {
    user,
    sessionExpiresAt,
    loaded,
    expired,
    loadFailed,
    isAuthenticated,
    setSession,
    clear,
    ensureLoaded,
  }
})
