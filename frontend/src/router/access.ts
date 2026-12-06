import type { RouteLocationNormalized, RouteLocationRaw, Router } from 'vue-router'

import { type NavFeatureFlags, navFeatureFlags } from '@/config/features'
import { useCurrentUser } from '@/features/auth'

/** Flagi funkcji i uprawnienia bieżącego użytkownika – wejście guarda tras. */
export interface RouteAccessContext {
  flags: Readonly<NavFeatureFlags>
  permissions: readonly string[]
}

/**
 * Czy trasa jest dostępna: każdy dopasowany rekord (rodzic i dziecko) musi mieć włączoną
 * flagę `meta.feature` i uprawnienie `meta.permission`, jeśli je deklaruje.
 */
export function canAccessRoute(
  route: Pick<RouteLocationNormalized, 'matched'>,
  ctx: RouteAccessContext,
): boolean {
  return route.matched.every(
    ({ meta }) =>
      (!meta.feature || ctx.flags[meta.feature]) &&
      (!meta.permission || ctx.permissions.includes(meta.permission)),
  )
}

function getDefaultAccessContext(): RouteAccessContext {
  return { flags: navFeatureFlags, permissions: useCurrentUser().user.value.permissions }
}

/**
 * Guard UX: niedostępną trasę (wyłączona funkcja albo brak uprawnienia) renderuje jako
 * „Nie znaleziono” bez zmiany adresu – nie zdradza, że strona istnieje.
 *
 * To wyłącznie UX, nie zabezpieczenie: autoryzację każdej operacji i odczytu danych
 * zawsze egzekwuje serwer.
 */
export function installRouteAccessGuard(
  router: Router,
  getContext: () => RouteAccessContext = getDefaultAccessContext,
): void {
  router.beforeEach((to): true | RouteLocationRaw => {
    if (to.name === 'not-found' || canAccessRoute(to, getContext())) return true
    return {
      name: 'not-found',
      params: { pathMatch: to.path.split('/').slice(1) },
      query: to.query,
      hash: to.hash,
    }
  })
}
