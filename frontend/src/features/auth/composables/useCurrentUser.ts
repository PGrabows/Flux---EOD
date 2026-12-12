import { readonly, ref } from 'vue'

import type { CurrentUser } from '../types'

/**
 * Dane zalogowanego użytkownika.
 *
 * TODO: zastąpić mock zapytaniem TanStack Query do `GET /api/auth/me`
 * po wdrożeniu sesji w backendzie.
 */
export function useCurrentUser() {
  // Mock: administrator systemu (rola SysAdmin wg RBAC Matrix) – uprawnienia administracyjne.
  const user = ref<CurrentUser>({
    id: 'mock-user',
    fullName: 'Jan Kowalski',
    email: 'jan.kowalski@fluxis.pl',
    roleLabel: 'Administrator',
    roles: ['SysAdmin'],
    permissions: [
      'users:view',
      'users:create',
      'users:edit',
      'users:delete',
      'roles:assign',
      'roles:manage',
      'permissions:manage',
      'profile:edit',
      'integrations:view',
      'integrations:configure',
      'integrations:sync',
      'audit:view',
      'audit:export',
      'dashboard:view',
      'settings:manage',
      // Dokumenty (demo): podgląd, rejestracja, pobieranie i decyzje w obiegu.
      'documents:view',
      'documents:upload',
      'documents:download',
      'workflow:submit',
      'workflow:approve',
      'workflow:reject',
      'workflow:history:view',
      // Portal ERP (demo): bez nich guard tras ukryłby pulpit, nieobecności, czas pracy i ustawienia.
      'erp:dashboard:view',
      'erp:leave:view',
      'erp:work-hours:view',
      'erp:settings:manage',
    ],
  })

  return { user: readonly(user) }
}
