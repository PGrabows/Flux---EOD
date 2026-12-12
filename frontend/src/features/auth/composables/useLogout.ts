import { useRouter } from 'vue-router'

/**
 * Wylogowanie bieżącego użytkownika.
 *
 * TODO(auth): wywołać `POST /api/auth/logout` (unieważnienie sesji/ciasteczka HttpOnly)
 * i wyczyścić cache TanStack Query, gdy backend udostępni sesje. Na razie tylko
 * przejście na ekran logowania.
 */
export function useLogout() {
  const router = useRouter()

  async function logout(): Promise<void> {
    await router.push({ name: 'login' })
  }

  return { logout }
}
