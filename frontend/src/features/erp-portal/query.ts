/** Widoki (zakładki) Portalu ERP z własnymi danymi. */
export type ErpQueryView =
  | 'dashboard'
  | 'requests'
  | 'request-catalog'
  | 'request-forms'
  | 'absences'
  | 'work-time'
  | 'payroll'
  | 'profile'

/**
 * Klucze zapytań TanStack Query Portalu ERP: `['erp-portal', <widok>, …]`, np.
 * `erpQueryKey('dashboard')`, `erpQueryKey('requests', { page: 1 })`. Wspólny prefiks
 * pozwala unieważnić wszystkie dane portalu jednym `invalidateQueries`.
 */
export function erpQueryKey<const T extends readonly unknown[]>(view: ErpQueryView, ...parts: T) {
  return ['erp-portal', view, ...parts] as const
}
