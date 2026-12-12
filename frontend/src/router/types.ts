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
    /**
     * Zakładka Portalu ERP podświetlana na tej trasie (nazwa trasy zakładki). Podstrony
     * modułów dziedziczą ją przez zagnieżdżenie albo ustawiają ją jawnie.
     */
    erpTab?: AppRouteName
    /**
     * Trasa-wejście układu (np. `/erp-portal`): guard przekierowuje z niej na pierwszą
     * dostępną trasę rodzeństwa z `meta.erpTab` (`./routeAccess`).
     */
    landing?: boolean
    /** Trasa „Nie znaleziono” układu (rekord layoutu); domyślnie `not-found`. */
    notFoundRoute?: AppRouteName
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
  | 'erp-dashboard'
  | 'erp-requests'
  | 'erp-request-new'
  | 'erp-request-form'
  | 'erp-absences'
  | 'erp-work-time'
  | 'erp-payroll'
  | 'erp-profile'
  | 'erp-settings'
  | 'erp-help'
  | 'erp-not-found'
  | 'settings'
  | 'not-found'
