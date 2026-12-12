import type { RouteLocationNormalized, RouteLocationRaw, Router } from 'vue-router'

import { navFeatureFlags } from '@/config/features'
import { useCurrentUser } from '@/features/auth'

import { canAccessRoute, type RouteAccessContext, resolveLandingTarget } from './routeAccess'

export {
  canAccessRoute,
  canAccessTarget,
  type RouteAccessContext,
  resolveLandingTarget,
} from './routeAccess'

function getDefaultAccessContext(): RouteAccessContext {
  return { flags: navFeatureFlags, permissions: useCurrentUser().user.value.permissions }
}

/**
 * „Nie znaleziono” właściwe dla układu trasy (np. not-found Portalu ERP w jego layoucie),
 * z zachowaniem adresu: `pathMatch` to część ścieżki za prefiksem układu.
 */
function notFoundLocation(to: RouteLocationNormalized): RouteLocationRaw {
  const name = to.meta.notFoundRoute ?? 'not-found'
  const prefix = to.matched.find((record) => record.meta.notFoundRoute)?.path ?? ''
  return {
    name,
    params: { pathMatch: to.path.slice(prefix.length).split('/').slice(1) },
    query: to.query,
    hash: to.hash,
  }
}

/**
 * Guard UX:
 * - trasę-wejście (`meta.landing`, np. `/erp-portal`) przekierowuje na pierwszą dostępną
 *   zakładkę;
 * - niedostępną trasę (wyłączona funkcja albo brak uprawnienia) renderuje jako
 *   „Nie znaleziono” właściwego układu bez zmiany adresu – nie zdradza, że strona istnieje.
 *
 * To wyłącznie UX, nie zabezpieczenie: autoryzację każdej operacji i odczytu danych
 * zawsze egzekwuje serwer.
 */
export function installRouteAccessGuard(
  router: Router,
  getContext: () => RouteAccessContext = getDefaultAccessContext,
): void {
  router.beforeEach((to): true | RouteLocationRaw => {
    if (to.name === (to.meta.notFoundRoute ?? 'not-found')) return true
    const ctx = getContext()
    if (to.meta.landing) {
      const target = resolveLandingTarget(router, to, ctx)
      if (target) return { ...target, query: to.query, hash: to.hash, replace: true }
    } else if (canAccessRoute(to, ctx)) {
      return true
    }
    return notFoundLocation(to)
  })
}
