import { describe, expect, it } from 'vitest'

import { fetchLeaveFormContext } from '../api'
import { createEmptyLeaveForm, createLeaveFormSchema, leaveFormContextSchema } from '../schemas'
import {
  getLeaveBalanceSummary,
  getLeaveWorkdays,
  toLeaveApprovalSteps,
  toLeaveTypeOptions,
  toSubstituteOptions,
} from '../utils'

const VALID = {
  leaveType: 'annual',
  startDate: '2026-12-03',
  endDate: '2026-12-09',
  substituteId: 'emp-00517',
  notes: 'Wyjazd rodzinny. Bieżące zadania przekazane zastępcy.',
}

function issuesOf(
  values: Record<string, unknown>,
  context?: Parameters<typeof createLeaveFormSchema>[0],
) {
  return fetchLeaveFormContext().then((data) => {
    const result = createLeaveFormSchema(context ?? data).safeParse(values)
    return result.success
      ? []
      : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`)
  })
}

describe('Wniosek urlopowy – dane formularza', () => {
  it('dane demo jak w Figmie: saldo 14 dni (2026), zastępca, przełożony, kroki', async () => {
    const context = await fetchLeaveFormContext()

    expect(context.balance).toEqual({ year: 2026, availableDays: 14 })
    expect(toLeaveTypeOptions(context)[0]).toEqual({ value: 'annual', label: 'Urlop wypoczynkowy' })
    expect(toSubstituteOptions(context)[0]).toEqual({
      value: 'emp-00517',
      label: 'Piotr Nowak, Finanse',
    })
    expect(toLeaveApprovalSteps(context)).toEqual([
      { title: 'Ty — złożenie wniosku', description: 'po kliknięciu „Złóż wniosek”' },
      { title: 'Anna Kowalska — przełożony', description: 'akceptacja, ok. 1 dzień' },
      { title: 'Dział kadr — potwierdzenie', description: 'ok. 1 dzień' },
    ])
    expect(context.holidays.some((holiday) => holiday.name === 'Boże Narodzenie')).toBe(true)
  })

  it('schemat danych odrzuca niepoprawną odpowiedź', async () => {
    const context = await fetchLeaveFormContext()
    expect(leaveFormContextSchema.safeParse({ ...context, leaveTypes: [] }).success).toBe(false)
    expect(
      leaveFormContextSchema.safeParse({ ...context, leaveTypes: ['annual', 'annual'] }).success,
    ).toBe(false)
    expect(leaveFormContextSchema.safeParse({ ...context, leaveTypes: ['vacation'] }).success).toBe(
      false,
    )
    expect(
      leaveFormContextSchema.safeParse({ ...context, balance: { year: 2026, availableDays: -1 } })
        .success,
    ).toBe(false)
  })

  it('wartości startowe: urlop wypoczynkowy, reszta pusta', async () => {
    expect(createEmptyLeaveForm(await fetchLeaveFormContext())).toEqual({
      leaveType: 'annual',
      startDate: '',
      endDate: '',
      substituteId: '',
      notes: '',
    })
    expect(
      createEmptyLeaveForm({ leaveTypes: [{ id: 'unpaid', label: 'Urlop bezpłatny' }] }).leaveType,
    ).toBe('unpaid')
  })
})

describe('Wniosek urlopowy – walidacja', () => {
  it('wartości z Figmy są poprawne', async () => {
    expect(await issuesOf(VALID)).toEqual([])
  })

  it('wymagane pola i poprawne daty', async () => {
    expect(
      await issuesOf({ leaveType: '', startDate: '', endDate: '', substituteId: '', notes: '' }),
    ).toEqual([
      'leaveType: Wybierz rodzaj urlopu',
      'startDate: Podaj datę rozpoczęcia urlopu',
      'endDate: Podaj datę zakończenia urlopu',
      'substituteId: Wybierz zastępcę',
    ])
    expect(await issuesOf({ ...VALID, startDate: '2026-02-30' })).toEqual([
      'startDate: Podaj poprawną datę',
    ])
    expect(await issuesOf({ ...VALID, substituteId: 'emp-unknown' })).toEqual([
      'substituteId: Wybierz zastępcę z listy',
    ])
    expect(await issuesOf({ ...VALID, leaveType: 'sick' })).toEqual([
      'leaveType: Wybierz rodzaj urlopu',
    ])
    expect(await issuesOf({ ...VALID, notes: 'x'.repeat(501) })).toEqual([
      'notes: Uwagi mogą mieć najwyżej 500 znaków',
    ])
  })

  it('reguły zakresu dat przy „Data do” (także obok innych błędów)', async () => {
    expect(await issuesOf({ ...VALID, endDate: '2026-12-01', substituteId: '' })).toEqual([
      'substituteId: Wybierz zastępcę',
      'endDate: Data do nie może być wcześniejsza niż data od',
    ])
    // Sobota–niedziela.
    expect(await issuesOf({ ...VALID, startDate: '2026-12-05', endDate: '2026-12-06' })).toEqual([
      'endDate: Wybrany okres nie obejmuje dni roboczych',
    ])
    // Boże Narodzenie (pt–sb) – dni wolne z kalendarza świąt.
    expect(await issuesOf({ ...VALID, startDate: '2026-12-25', endDate: '2026-12-26' })).toEqual([
      'endDate: Wybrany okres nie obejmuje dni roboczych',
    ])
    expect(
      await issuesOf({
        ...VALID,
        leaveType: 'unpaid',
        startDate: '2026-01-01',
        endDate: '2027-06-01',
      }),
    ).toEqual(['endDate: Okres urlopu może obejmować najwyżej rok'])
  })

  it('saldo: urlop wypoczynkowy nie ponad dostępne dni; bezpłatny – bez limitu salda', async () => {
    // 1–18 gru 2026: 14 dni roboczych = całe saldo.
    expect(await issuesOf({ ...VALID, startDate: '2026-12-01', endDate: '2026-12-18' })).toEqual([])
    expect(await issuesOf({ ...VALID, startDate: '2026-12-01', endDate: '2026-12-21' })).toEqual([
      'endDate: Wniosek przekracza dostępne saldo urlopu (14 dni)',
    ])
    expect(
      await issuesOf({
        ...VALID,
        leaveType: 'unpaid',
        startDate: '2026-12-01',
        endDate: '2026-12-21',
      }),
    ).toEqual([])
  })
})

describe('Wniosek urlopowy – saldo i dni robocze', () => {
  it('dni robocze bez weekendów i świąt; niepełny zakres → null', async () => {
    const { holidays } = await fetchLeaveFormContext()
    expect(getLeaveWorkdays({ startDate: '2026-12-03', endDate: '2026-12-09' }, holidays)).toBe(5)
    expect(getLeaveWorkdays({ startDate: '2026-12-21', endDate: '2026-12-31' }, holidays)).toBe(7)
    expect(getLeaveWorkdays({ startDate: '2026-12-03', endDate: '' }, holidays)).toBeNull()
  })

  it('podsumowanie salda jak w Figmie i przypadki brzegowe', () => {
    const balance = { year: 2026, availableDays: 14 }
    expect(getLeaveBalanceSummary(balance, 'annual', 5)).toEqual({
      year: 2026,
      available: '14 dni',
      request: '−5 dni',
      remaining: '9 dni',
      exceeded: false,
    })
    expect(getLeaveBalanceSummary(balance, 'annual', null)).toMatchObject({
      request: '0 dni',
      remaining: '14 dni',
    })
    expect(getLeaveBalanceSummary(balance, 'annual', 1)).toMatchObject({ request: '−1 dzień' })
    expect(getLeaveBalanceSummary(balance, 'annual', 16)).toMatchObject({
      remaining: '−2 dni',
      exceeded: true,
    })
    expect(getLeaveBalanceSummary(balance, 'childcare', 2)).toMatchObject({
      request: 'nie dotyczy',
      remaining: '14 dni',
      exceeded: false,
    })
  })
})
