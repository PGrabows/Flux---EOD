import { createMemoryHistory, createRouter } from 'vue-router'

import { routes } from '@/router'
import { installRouteAccessGuard, type RouteAccessContext } from '@/router/access'

/**
 * Router aplikacji na historii w pamięci – izolowany dla każdego testu, z tym samym
 * guardem dostępu co aplikacja (opcjonalnie z własnym kontekstem flag/uprawnień).
 */
export async function createTestRouter(
  initialPath = '/dashboard',
  getAccessContext?: () => RouteAccessContext,
) {
  const router = createRouter({ history: createMemoryHistory(), routes })
  installRouteAccessGuard(router, getAccessContext)
  await router.push(initialPath)
  await router.isReady()
  return router
}
