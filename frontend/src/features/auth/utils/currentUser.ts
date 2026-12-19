import type { AuthSession } from '../schemas'
import type { CurrentUser } from '../types'

/**
 * Etykiety ról z `docs/RBAC_Permissions_Matrix.md` (kod roli → nazwa po polsku), od najwyższej
 * – kolejność decyduje, którą rolę pokazujemy przy kilku rolach.
 */
const ROLE_LABELS = new Map<string, string>([
  ['SysAdmin', 'Administrator'],
  ['DocManager', 'Menedżer dokumentów'],
  ['FinDirector', 'Dyrektor finansowy'],
  ['Finance', 'Finanse'],
  ['Controlling', 'Controlling'],
  ['HoD', 'Kierownik działu'],
  ['HR', 'Kadry (HR)'],
  ['TeamCoordinator', 'Koordynator zespołu'],
  ['Author', 'Autor'],
  ['Viewer', 'Odbiorca (podgląd)'],
])

const DEFAULT_ROLE_LABEL = 'Użytkownik'

/** Etykieta najwyższej roli wg macierzy RBAC; tylko nieznane kody – pierwszy z nich bez zmian. */
export function getRoleLabel(roles: readonly string[]): string {
  for (const [code, label] of ROLE_LABELS) {
    if (roles.includes(code)) return label
  }
  return roles[0] ?? DEFAULT_ROLE_LABEL
}

/** Brak sesji – puste dane i brak uprawnień (trasy chronione i tak przekierują na logowanie). */
export const ANONYMOUS_USER: Readonly<CurrentUser> = Object.freeze({
  id: '',
  username: '',
  fullName: '',
  roleLabel: '',
  roles: [],
  permissions: [],
})

export function toCurrentUser(session: Pick<AuthSession, 'user' | 'permissions'>): CurrentUser {
  const { user, permissions } = session
  return {
    id: user.id,
    username: user.username,
    fullName: user.displayName,
    email: user.email ?? undefined,
    roleLabel: getRoleLabel(user.roles),
    roles: [...user.roles],
    permissions: [...permissions],
  }
}
