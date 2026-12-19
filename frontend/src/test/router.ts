import { createMemoryHistory, createRouter } from 'vue-router'

import { installAuthGuard } from '@/features/auth'
import { routes } from '@/router'
import { installRouteAccessGuard, type RouteAccessContext } from '@/router/access'

/**
 * Router aplikacji na historii w pamięci – izolowany dla każdego testu, z tymi samymi
 * guardami co aplikacja: sesja (`installAuthGuard`) i dostęp (opcjonalnie z własnym
 * kontekstem flag/uprawnień).
 */
export async function createTestRouter(
  initialPath = '/dashboard',
  getAccessContext?: () => RouteAccessContext,
) {
  const router = createRouter({ history: createMemoryHistory(), routes })
  installAuthGuard(router)
  installRouteAccessGuard(router, getAccessContext)
  await router.push(initialPath)
  await router.isReady()
  return router
}
