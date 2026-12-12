import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { type RouteLocationRaw, useRouter } from 'vue-router'

import { navFeatureFlags } from '@/config/features'
import { canAccessTarget, type RouteAccessContext } from '@/router/routeAccess'

/**
 * Czy cel linku portalu jest dostępny dla użytkownika (wymagania trasy docelowej – jak guard
 * i zakładki nagłówka). Tylko UX: ukrywa linki prowadzące na „Nie znaleziono”; autoryzację
 * egzekwuje serwer.
 */
export function useErpRouteAccess(permissions: MaybeRefOrGetter<readonly string[]>) {
  const router = useRouter()
  const context = computed<RouteAccessContext>(() => ({
    flags: navFeatureFlags,
    permissions: toValue(permissions),
  }))

  return {
    canAccess: (to: RouteLocationRaw) => canAccessTarget(router, to, context.value),
  }
}
