import 'vue-router'

import type { NavFeatureFlags } from '@/config/features'
import type { Permission } from '@/config/permissions'

declare module 'vue-router' {
  interface RouteMeta {
    /** Tytuł widoku (po polsku) – używany m.in. w niewidocznym nagłówku `h1`. */
    title?: string
    /**
     * Znacznik tras wymagających zalogowania. Na razie NIE jest egzekwowany
     * (brak sesji i guarda) – guard bez prawdziwej sesji udawałby zabezpieczenie.
     * Autoryzacja i tak zawsze odbywa się po stronie serwera.
     */
    requiresAuth?: boolean
    /** Flaga funkcji wymagana do wejścia na trasę (guard UX – `./access`). */
    feature?: keyof NavFeatureFlags
    /**
     * Uprawnienie (kod z RBAC Matrix) wymagane do wejścia na trasę. Tylko UX – bez niego
     * guard pokazuje „Nie znaleziono”; autoryzację zawsze egzekwuje serwer.
     */
    permission?: Permission
  }
}

/** Nazwy tras aplikacji – używane w nawigacji zamiast surowych ścieżek. */
export type AppRouteName =
  | 'login'
  | 'dashboard'
  | 'documents'
  | 'document-new'
  | 'document-details'
  | 'budgets'
  | 'budget-details'
  | 'my-center'
  | 'processes'
  | 'erp-portal'
  | 'settings'
  | 'not-found'
