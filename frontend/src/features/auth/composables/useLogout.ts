import { useQueryClient } from '@tanstack/vue-query'
import { useRouter } from 'vue-router'

import { logoutRequest } from '../api/auth'
import { useSessionStore } from '../stores/session'

/**
 * Wylogowanie: `POST /api/auth/logout` (unieważnia sesję i czyści ciasteczko HttpOnly),
 * wyczyszczenie stanu sesji i cache TanStack Query, przejście na ekran logowania.
 */
export function useLogout() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const session = useSessionStore()

  async function logout(): Promise<void> {
    try {
      await logoutRequest()
    } catch {
      // 401 (sesja już wygasła) albo brak połączenia – lokalnie i tak kończymy sesję.
    }
    session.clear()
    queryClient.clear()
    await router.push({ name: 'login' })
  }

  return { logout }
}
