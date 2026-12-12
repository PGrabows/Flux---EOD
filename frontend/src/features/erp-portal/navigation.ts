import type { ErpNavItem } from './types'

/*
 * Nawigacja Portalu ERP: etykiety, kolejność i liczniki. Wymagania dostępu deklarują
 * wyłącznie trasy (`@/router`) – widoczność liczy `canAccessTarget` z `@/router/routeAccess`.
 */

/** Zakładki górnego paska Portalu ERP w kolejności z Figmy. */
export const erpNavTabs: readonly ErpNavItem[] = [
  { id: 'erp-dashboard', label: 'Pulpit', to: { name: 'erp-dashboard' } },
  {
    id: 'erp-requests',
    label: 'Wnioski',
    to: { name: 'erp-requests' },
    counterKey: 'requests',
    counterLabel: 'oczekujące',
  },
  { id: 'erp-absences', label: 'Nieobecności', to: { name: 'erp-absences' } },
  { id: 'erp-work-time', label: 'Czas pracy', to: { name: 'erp-work-time' } },
  { id: 'erp-payroll', label: 'Wynagrodzenia', to: { name: 'erp-payroll' } },
  { id: 'erp-profile', label: 'Moje dane', to: { name: 'erp-profile' } },
]

/** Linki menu użytkownika (pod awatarem); „Wyloguj” to akcja, nie link. */
export const erpUserMenuLinks: readonly ErpNavItem[] = [
  { id: 'erp-settings', label: 'Ustawienia', to: { name: 'erp-settings' } },
  { id: 'erp-help', label: 'Pomoc i dokumentacja', to: { name: 'erp-help' } },
]
