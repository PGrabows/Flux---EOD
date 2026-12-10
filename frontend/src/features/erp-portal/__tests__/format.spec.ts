import { describe, expect, it } from 'vitest'

import { NBSP } from '@/lib/format'

import {
  ERP_WEEKDAY_SHORT,
  formatErpAmount,
  formatErpCurrency,
  formatErpDate,
  formatErpDateRange,
  formatErpDays,
  formatErpDuration,
  formatErpHours,
  formatErpLongDate,
  formatErpMonth,
  formatErpMonthLocative,
  formatErpRelativeTime,
  formatErpWeekdayShort,
  formatErpWorkdays,
  joinErpMeta,
} from '../utils/format'
import { countErpPendingRequests, getErpAbsenceTone, isErpPendingRequest } from '../utils/status'
import { toWeekChartDays } from '../utils/workWeek'

describe('formatowanie Portalu ERP', () => {
  it('czas pracy', () => {
    expect(formatErpDuration(3750)).toBe('62 h 30 min')
    expect(formatErpDuration(60)).toBe('1 h')
    expect(formatErpDuration(45)).toBe('45 min')
    expect(formatErpDuration(0)).toBe('0 h')
    expect(formatErpHours(480)).toBe('8 h')
    expect(formatErpHours(450)).toBe('7,5 h')
  })

  it('dni, dni robocze i kwoty', () => {
    expect(formatErpDays(14)).toBe('14 dni')
    expect(formatErpDays(1)).toBe('1 dzień')
    expect(formatErpWorkdays(5)).toBe('5 dni roboczych')
    expect(formatErpWorkdays(3)).toBe('3 dni robocze')
    expect(formatErpWorkdays(1)).toBe('1 dzień roboczy')
  })

  it('kwoty w groszach (jeden kontrakt kwot portalu)', () => {
    expect(formatErpCurrency(612000)).toBe(`6${NBSP}120,00${NBSP}PLN`)
    expect(formatErpCurrency(-51526, 'EUR')).toBe(`\u2212515,26${NBSP}EUR`)
    expect(formatErpCurrency(1)).toBe(`0,01${NBSP}PLN`)
    expect(formatErpAmount(845000)).toBe(`8${NBSP}450,00`)
  })

  it('skróty dni tygodnia (Figma) – jedno źródło', () => {
    expect(ERP_WEEKDAY_SHORT).toEqual(['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So'])
    expect(formatErpWeekdayShort(new Date(2026, 10, 12))).toBe('Cz')
    expect(formatErpWeekdayShort(new Date(2026, 10, 15))).toBe('Nd')
  })

  it('daty i zakresy', () => {
    expect(formatErpDate('2026-11-10')).toBe('10 lis 2026')
    expect(formatErpLongDate(new Date(2026, 10, 12, 10))).toBe('Czwartek, 12 listopada 2026')
    expect(formatErpMonth('2026-10')).toBe('październik')
    expect(formatErpMonth('2026-10', true)).toBe('październik 2026')
    expect(formatErpMonthLocative('2026-11')).toBe('listopadzie')
    expect(formatErpDateRange('2026-12-03', '2026-12-09')).toBe('3–9 gru 2026')
    expect(formatErpDateRange('2026-11-28', '2026-12-02')).toBe('28 lis – 2 gru 2026')
    expect(formatErpDateRange('2026-12-30', '2027-01-02')).toBe('30 gru 2026 – 2 sty 2027')
    expect(formatErpDateRange('2026-12-24', '2026-12-24')).toBe('24 gru 2026')
  })

  it('czas względny i linia meta', () => {
    const asOf = new Date(2026, 10, 12, 10)
    expect(formatErpRelativeTime('2026-11-12T08:00:00', asOf)).toBe('2 godz. temu')
    expect(formatErpRelativeTime('2026-11-12T09:45:00', asOf)).toBe('15 min temu')
    expect(formatErpRelativeTime('2026-11-11T15:30:00', asOf)).toBe('wczoraj')
    expect(formatErpRelativeTime('2026-11-09T15:30:00', asOf)).toBe('3 dni temu')
    expect(joinErpMeta('wczoraj', null, 'HR')).toBe('wczoraj · HR')
  })

  it('dni wykresu tygodnia: kolejność, skróty, święto i dzień bieżący', () => {
    const days = toWeekChartDays(
      [
        { date: '2026-11-10', workedMinutes: 450, holiday: null },
        { date: '2026-11-09', workedMinutes: 480, holiday: null },
        { date: '2026-11-11', workedMinutes: null, holiday: 'Święto Niepodległości' },
        { date: '2026-11-12', workedMinutes: 360, holiday: null },
      ],
      new Date(2026, 10, 12, 10),
    )
    expect(days.map((d) => d.label)).toEqual(['Pn', 'Wt', 'Śr', 'Cz'])
    expect(days[2]!.note).toBe('Święto')
    expect(days.map((d) => d.isToday)).toEqual([false, false, false, true])
  })
})

describe('statusy Portalu ERP (kolor z enuma)', () => {
  it('wnioski „w toku” = do akceptacji + wersje robocze (bez „W realizacji”)', () => {
    expect(
      countErpPendingRequests(['awaiting-approval', 'draft', 'in-progress', 'approved', 'draft']),
    ).toEqual({ awaitingApproval: 1, drafts: 2, total: 3 })
    expect(isErpPendingRequest('in-progress')).toBe(false)
    expect(isErpPendingRequest('draft')).toBe(true)
  })

  it('kafelek nieobecności wg statusu', () => {
    expect(getErpAbsenceTone('awaiting-approval')).toBe('amber')
    expect(getErpAbsenceTone('in-progress')).toBe('amber')
    expect(getErpAbsenceTone('approved')).toBe('blue')
    expect(getErpAbsenceTone('rejected')).toBe('red')
    expect(getErpAbsenceTone('draft')).toBe('neutral')
  })
})
