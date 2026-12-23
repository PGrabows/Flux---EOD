import { describe, expect, it } from 'vitest'

import { createMockSession } from '@/features/auth/mocks/session'
import { getRoleLabel, toCurrentUser } from '@/features/auth/utils/currentUser'

describe('getRoleLabel', () => {
  it.each([
    [['SysAdmin'], 'Administrator'],
    [['HoD', 'Author'], 'Kierownik działu'],
    [['Author', 'HoD'], 'Kierownik działu'],
    [['Viewer', 'Finance', 'FinDirector'], 'Dyrektor finansowy'],
    [['TeamCoordinator', 'HR'], 'Kadry (HR)'],
    [['NowaRola', 'Viewer'], 'Odbiorca (podgląd)'],
    [['NowaRola'], 'NowaRola'],
    [[], 'Użytkownik'],
  ])('%j → %s', (roles, label) => {
    expect(getRoleLabel(roles)).toBe(label)
  })
})

describe('toCurrentUser', () => {
  it('mapuje odpowiedź /auth/me na użytkownika UI', () => {
    const session = createMockSession()
    expect(toCurrentUser(session)).toEqual({
      id: 'mock-user',
      username: 'jan.kowalski',
      fullName: 'Jan Kowalski',
      email: 'jan.kowalski@fluxis.pl',
      roleLabel: 'Administrator',
      roles: ['SysAdmin'],
      permissions: session.permissions,
    })
  })

  it('brak e-maila (null) → undefined', () => {
    const session = createMockSession()
    session.user.email = null
    expect(toCurrentUser(session).email).toBeUndefined()
  })
})
