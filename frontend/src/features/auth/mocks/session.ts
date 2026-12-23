import type { AuthSession } from '../schemas'

/** Czas bezczynności sesji z backendu (30 min) – tylko do wypełnienia `sessionExpiresAt`. */
const MOCK_SESSION_TTL_MS = 30 * 60 * 1000

/**
 * Przykładowa sesja administratora (rola SysAdmin wg RBAC Matrix).
 *
 * Używana WYŁĄCZNIE w buildzie demo (`VITE_DEMO_MODE=true`, statyczny podgląd bez backendu)
 * oraz jako domyślny zalogowany użytkownik w testach (`src/test/setup.ts`).
 */
export function createMockSession(): AuthSession {
  return {
    user: {
      id: 'mock-user',
      username: 'jan.kowalski',
      displayName: 'Jan Kowalski',
      email: 'jan.kowalski@fluxis.pl',
      roles: ['SysAdmin'],
    },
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
    // Demo nie wysyła żądań do backendu, więc token nie jest używany.
    csrfToken: '',
    sessionExpiresAt: new Date(Date.now() + MOCK_SESSION_TTL_MS).toISOString(),
  }
}
