import type { AppRouteName } from '@/router/types'

/**
 * Prezentacyjny model użytkownika dla nagłówka Portalu ERP. Komponenty feature'a nie
 * zależą od `@/features/auth` – layout mapuje `CurrentUser` na ten kształt.
 */
export interface ErpPortalUser {
  displayName: string
  roleLabel: string
  email?: string
}

/**
 * Klucze liczników przy zakładkach portalu (konwencja jak w sidebarze: klucze danych
 * w camelCase, `id` pozycji i nazwy tras w kebab-case).
 */
export type ErpNavCounterKey = 'requests'

export type ErpNavCounters = Partial<Record<ErpNavCounterKey, number>>

/**
 * Pozycja nawigacji portalu – zakładka w nagłówku albo link w menu użytkownika.
 * Widoczność wynika z wymagań trasy docelowej (`meta.permission`/`meta.feature`) –
 * nawigacja nie deklaruje własnych uprawnień.
 */
export interface ErpNavItem {
  id: string
  label: string
  to: { name: AppRouteName }
  /** Klucz licznika (badge); brak – pozycja bez badge. */
  counterKey?: ErpNavCounterKey
  /** Opis licznika dla czytników ekranu, np. „oczekujące” → „Wnioski, oczekujące: 2”. */
  counterLabel?: string
}
