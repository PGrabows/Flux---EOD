import type { RouteLocationNormalized, RouteLocationRaw, Router } from 'vue-router'

import type { NavFeatureFlags } from '@/config/features'

import type { AppRouteName } from './types'

/*
 * Czyste reguły dostępu do tras (bez zależności od features) – wspólne dla guarda
 * (`./access`) i nawigacji (sidebar EOD, zakładki Portalu ERP). Jedno źródło prawdy:
 * wymagania (`meta.permission`, `meta.feature`) deklarują wyłącznie trasy.
 * To tylko UX – autoryzację zawsze egzekwuje serwer.
 */

/** Flagi funkcji i uprawnienia bieżącego użytkownika – wejście guarda i nawigacji. */
export interface RouteAccessContext {
  flags: Readonly<NavFeatureFlags>
  permissions: readonly string[]
}

type RouteResolver = Pick<Router, 'resolve'>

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

/**
 * Dla trasy-wejścia (`meta.landing`) zwraca pierwszą dostępną zakładkę – rekord rodzeństwa
 * z `meta.erpTab`, w kolejności definicji tras. Brak dostępnej zakładki → `undefined`.
 */
export function resolveLandingTarget(
  router: RouteResolver,
  landing: Pick<RouteLocationNormalized, 'matched'>,
  ctx: RouteAccessContext,
): { name: AppRouteName } | undefined {
  const siblings = landing.matched.at(-2)?.children ?? []
  for (const record of siblings) {
    // Tylko trasy zakładek (`erpTab` = własna nazwa) – nie podstrony typu „Nowy wniosek”.
    if (typeof record.name !== 'string' || record.meta?.erpTab !== record.name) continue
    const target = { name: record.name as AppRouteName }
    if (canAccessRoute(router.resolve(target), ctx)) return target
  }
  return undefined
}

/**
 * Czy cel linku nawigacji jest dostępny. Trasa-wejście jest dostępna, gdy istnieje
 * dostępna zakładka, do której guard przekieruje.
 */
export function canAccessTarget(
  router: RouteResolver,
  to: RouteLocationRaw,
  ctx: RouteAccessContext,
): boolean {
  const resolved = router.resolve(to)
  if (resolved.meta.landing) return resolveLandingTarget(router, resolved, ctx) !== undefined
  return canAccessRoute(resolved, ctx)
}
