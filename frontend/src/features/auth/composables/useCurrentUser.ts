import { computed } from 'vue'

import { useSessionStore } from '../stores/session'
import type { CurrentUser } from '../types'
import { ANONYMOUS_USER } from '../utils/currentUser'

/**
 * Dane zalogowanego użytkownika z sesji (`GET /api/auth/me`). Bez sesji – pusty użytkownik
 * bez uprawnień (trasy chronione i tak przekierowuje na logowanie guard `installAuthGuard`).
 */
export function useCurrentUser() {
  const session = useSessionStore()
  const user = computed<Readonly<CurrentUser>>(() => session.user ?? ANONYMOUS_USER)
  return { user }
}
