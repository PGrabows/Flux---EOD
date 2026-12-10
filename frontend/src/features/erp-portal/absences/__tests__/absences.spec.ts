import { describe, expect, it } from 'vitest'

import { fetchErpAbsences } from '../api'
import { absenceSchema, absencesDataSchema } from '../schemas'
import type { Absence, AbsenceCalendarMonth, AbsencesData } from '../types'
import {
  buildAbsenceCalendar,
  formatAbsenceLength,
  formatCalendarTitle,
  getAbsenceHistory,
  formatRemainingDays,
  getAbsenceLegend,
  getCalendarWeekdays,
  getInitialCalendarMonth,
  shiftCalendarMonth,
  toAbsencesViewModel,
} from '../utils'

const dayKinds = (calendar: AbsenceCalendarMonth) =>
  Object.fromEntries(
    calendar.weeks.flat().map((day) => [day.date, day.isOutside ? 'outside' : day.kind]),
  )

describe('Nieobecności ERP – dane demo', () => {
  it('model widoku odpowiada Figmie', async () => {
    const view = toAbsencesViewModel(await fetchErpAbsences())

    expect(view.year).toBe(2026)
    expect(
      view.kpis.map(({ label, value, description, tone }) => [label, value, description, tone]),
    ).toEqual([
      ['Dostępny urlop', '14 dni', 'z 26 dni w 2026 roku', 'blue'],
      ['Wykorzystano', '12 dni', 'urlop wypoczynkowy w 2026', 'violet'],
      ['Urlop na żądanie', '1 z 4 dni', 'pozostały 3 dni', 'amber'],
      ['Zaplanowane', '5 dni', '3–9 gru 2026 · do akceptacji', 'green'],
    ])
    expect(
      view.planned.map(({ title, meta, tone, status, statusTone }) => [
        title,
        meta,
        tone,
        status,
        statusTone,
      ]),
    ).toEqual([
      ['Urlop wypoczynkowy', '3–9 gru 2026 · 5 dni roboczych', 'amber', 'Do akceptacji', 'amber'],
    ])
    expect(view.upcomingHolidays.map(({ title, meta, tone }) => [title, meta, tone])).toEqual([
      ['Wigilia', 'czwartek, 24 gru 2026', 'neutral'],
      ['Boże Narodzenie', '25–26 gru 2026', 'neutral'],
      ['Nowy Rok', 'piątek, 1 sty 2027', 'neutral'],
    ])
    expect(
      view.history.map(({ title, meta, tone, status }) => [title, meta, tone, status]),
    ).toEqual([
      ['Urlop wypoczynkowy', '14–23 lip 2026 · 8 dni roboczych', 'blue', 'Zaakceptowany'],
      ['Urlop na żądanie', '6 paź 2026 · 1 dzień', 'blue', 'Zaakceptowany'],
      ['Urlop wypoczynkowy', '16–18 mar 2026 · 3 dni robocze', 'blue', 'Zaakceptowany'],
    ])
    expect(view.initialMonth).toBe('2026-12')
  })

  it('kalendarz grudnia 2026: tydzień od poniedziałku, urlop tylko w dni robocze, święta', async () => {
    const data = await fetchErpAbsences()
    const calendar = buildAbsenceCalendar('2026-12', data)

    expect(calendar.title).toBe('Grudzień 2026')
    expect(calendar.weeks).toHaveLength(5)
    expect(calendar.weeks.every((week) => week.length === 7)).toBe(true)
    expect(calendar.weeks[0]!.map((day) => day.dayOfMonth)).toEqual([30, 1, 2, 3, 4, 5, 6])
    expect(calendar.weeks[4]!.map((day) => day.dayOfMonth)).toEqual([28, 29, 30, 31, 1, 2, 3])

    const kinds = dayKinds(calendar)
    expect(kinds['2026-11-30']).toBe('outside')
    expect(kinds['2027-01-01']).toBe('outside')
    expect(
      ['03', '04', '05', '06', '07', '08', '09', '10'].map((d) => kinds[`2026-12-${d}`]),
    ).toEqual([
      'leave-pending',
      'leave-pending',
      'weekend',
      'weekend',
      'leave-pending',
      'leave-pending',
      'leave-pending',
      'workday',
    ])
    expect(['24', '25', '26', '27'].map((d) => kinds[`2026-12-${d}`])).toEqual([
      'holiday',
      'holiday',
      'holiday',
      'weekend',
    ])

    const day3 = calendar.weeks[0]![3]!
    expect(day3.label).toBe('czwartek, 3 grudnia 2026 – Urlop wypoczynkowy (do akceptacji)')
    expect(calendar.weeks[3]![3]!.note).toBe('Wigilia')
    expect(getAbsenceLegend(calendar).map((item) => item.label)).toEqual([
      'Urlop (do akceptacji)',
      'Dzień wolny / święto',
    ])
  })

  it('inne miesiące: zaakceptowany urlop w legendzie, „dziś” wg asOf, 6 tygodni', async () => {
    const data = await fetchErpAbsences()
    const july = buildAbsenceCalendar('2026-07', data)
    expect(dayKinds(july)['2026-07-14']).toBe('leave-approved')
    expect(getAbsenceLegend(july).map((item) => item.kind)).toEqual([
      'leave-pending',
      'leave-approved',
      'holiday',
    ])

    const november = buildAbsenceCalendar('2026-11', data)
    expect(november.weeks).toHaveLength(6)
    expect(
      november.weeks
        .flat()
        .filter((day) => day.isToday)
        .map((day) => day.date),
    ).toEqual(['2026-11-12'])
    expect(dayKinds(november)['2026-11-11']).toBe('holiday')
  })

  it('nazwy dni tygodnia i przesuwanie miesięcy', () => {
    expect(getCalendarWeekdays().map((day) => day.short)).toEqual([
      'Pn',
      'Wt',
      'Śr',
      'Cz',
      'Pt',
      'So',
      'Nd',
    ])
    expect(getCalendarWeekdays()[0]!.long).toBe('poniedziałek')
    expect(shiftCalendarMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftCalendarMonth('2026-01', -1)).toBe('2025-12')
  })

  it('formatowanie długości i pozostałych dni', () => {
    expect(formatAbsenceLength({ from: '2026-10-06', to: '2026-10-06', workdays: 1 })).toBe(
      '1 dzień',
    )
    expect(formatAbsenceLength({ from: '2026-03-16', to: '2026-03-18', workdays: 3 })).toBe(
      '3 dni robocze',
    )
    expect(formatRemainingDays(1)).toBe('pozostał 1 dzień')
    expect(formatRemainingDays(3)).toBe('pozostały 3 dni')
    expect(formatRemainingDays(0)).toBe('pozostało 0 dni')
  })

  it('bez zaplanowanych: KPI 0 dni, kalendarz w miesiącu asOf', async () => {
    const data: AbsencesData = {
      ...(await fetchErpAbsences()),
      absences: [],
    }
    const view = toAbsencesViewModel(data)
    expect(view.kpis[3]).toMatchObject({
      value: '0 dni',
      description: 'brak zaplanowanych nieobecności',
    })
    expect(view.initialMonth).toBe('2026-11')
    expect(getInitialCalendarMonth([], new Date(2026, 4, 2))).toBe('2026-05')
  })

  it('wersje robocze: na liście zaplanowanych, ale nie w KPI ani w miesiącu kalendarza', async () => {
    const base = await fetchErpAbsences()
    const draft: Absence = {
      id: 'draft-nov',
      type: 'annual',
      from: '2026-11-23',
      to: '2026-11-24',
      workdays: 2,
      status: 'draft',
    }
    const view = toAbsencesViewModel({ ...base, absences: [...base.absences, draft] })
    expect(view.planned.map((item) => item.status)).toEqual(['Wersja robocza', 'Do akceptacji'])
    expect(view.planned[0]!.tone).toBe('neutral')
    expect(view.kpis[3]).toMatchObject({
      value: '5 dni',
      description: '3–9 gru 2026 · do akceptacji',
    })
    expect(view.initialMonth).toBe('2026-12')
    expect(dayKinds(buildAbsenceCalendar('2026-11', base))['2026-11-23']).toBe('workday')
  })

  it('historia roku obejmuje nieobecności przecinające granicę roku', () => {
    const absence = (id: string, from: string, to: string): Absence => ({
      id,
      type: 'annual',
      from,
      to,
      workdays: 3,
      status: 'approved',
    })
    const items = [
      absence('przelom-starego', '2025-12-29', '2026-01-02'),
      absence('rok-wczesniej', '2025-06-01', '2025-06-03'),
      absence('przelom-nowego', '2026-12-30', '2027-01-04'),
    ]
    expect(getAbsenceHistory(items, '2027-02-01', 2026).map((item) => item.id)).toEqual([
      'przelom-starego',
      'przelom-nowego',
    ])
    expect(getAbsenceHistory(items, '2027-02-01', 2025).map((item) => item.id)).toEqual([
      'przelom-starego',
      'rok-wczesniej',
    ])
  })

  it('kalendarz: Nowy Rok, luty przestępny i nieprzestępny, tytuły sąsiednich miesięcy', async () => {
    const data = await fetchErpAbsences()
    const january = buildAbsenceCalendar('2027-01', data)
    expect(january.title).toBe('Styczeń 2027')
    expect(dayKinds(january)['2027-01-01']).toBe('holiday')
    expect(january.weeks[0]!.find((day) => day.date === '2027-01-01')!.note).toBe('Nowy Rok')
    expect(dayKinds(january)['2027-01-06']).toBe('holiday')

    const inMonth = (calendar: AbsenceCalendarMonth) =>
      calendar.weeks.flat().filter((day) => !day.isOutside)
    expect(inMonth(buildAbsenceCalendar('2028-02', data))).toHaveLength(29)
    expect(inMonth(buildAbsenceCalendar('2027-02', data)).at(-1)!.date).toBe('2027-02-28')
    // Luty 2027 zaczyna się w poniedziałek i ma 28 dni – dokładnie 4 tygodnie.
    expect(buildAbsenceCalendar('2027-02', data).weeks).toHaveLength(4)

    expect(formatCalendarTitle(shiftCalendarMonth('2026-12', 1))).toBe('Styczeń 2027')
    expect(formatCalendarTitle(shiftCalendarMonth('2026-01', -1))).toBe('Grudzień 2025')
  })

  it('schemat odrzuca błędne dane', async () => {
    const data = await fetchErpAbsences()
    const absence = data.absences[0]!
    expect(absenceSchema.safeParse({ ...absence, from: '2026-12-10' }).success).toBe(false)
    expect(absenceSchema.safeParse({ ...absence, type: 'vacation' }).success).toBe(false)
    expect(absenceSchema.safeParse({ ...absence, workdays: 0 }).success).toBe(false)
    expect(
      absencesDataSchema.safeParse({
        ...data,
        leave: { ...data.leave, onDemand: { usedDays: 5, limitDays: 4 } },
      }).success,
    ).toBe(false)
    expect(absencesDataSchema.safeParse({ ...data, asOf: '12.11.2026' }).success).toBe(false)
  })
})
