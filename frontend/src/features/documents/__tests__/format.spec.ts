import { describe, expect, it } from 'vitest'

import { NBSP } from '@/lib/format'

import {
  formatAmount,
  formatAmountRange,
  formatDateLong,
  formatDateTimeLong,
  formatDateTimeShort,
  formatDayMonth,
  formatDocumentCount,
  formatDocumentDate,
  formatFileSize,
  formatFilterDateRange,
  formatMoney,
  formatNip,
  getOrganizationBadge,
} from '../utils/format'

describe('formatDocumentDate', () => {
  it('formatuje datę i godzinę po polsku', () => {
    expect(formatDocumentDate('2026-10-28T14:32:00')).toEqual({
      date: '28 paź 2026',
      time: '14:32',
    })
    expect(formatDocumentDate('2026-01-05T09:07:00')).toEqual({ date: '5 sty 2026', time: '09:07' })
  })
})

describe('formatDocumentCount', () => {
  it.each([
    [0, '0 dokumentów'],
    [1, '1 dokument'],
    [2, '2 dokumenty'],
    [4, '4 dokumenty'],
    [5, '5 dokumentów'],
    [12, '12 dokumentów'],
    [14, '14 dokumentów'],
    [22, '22 dokumenty'],
    [112, '112 dokumentów'],
    [126, '126 dokumentów'],
  ])('%i → „%s”', (count, expected) => {
    expect(formatDocumentCount(count)).toBe(expected)
  })
})

describe('formatFilterDateRange', () => {
  it.each([
    ['2026-10-01', '2026-10-31', '01.10 \u2013 31.10.2026'],
    ['2025-12-01', '2026-01-31', '01.12.2025 \u2013 31.01.2026'],
    ['2026-10-01', null, 'od 01.10.2026'],
    [null, '2026-10-31', 'do 31.10.2026'],
    [null, null, ''],
  ] as const)('%s – %s → „%s”', (from, to, expected) => {
    expect(formatFilterDateRange(from, to)).toBe(expected)
  })
})

describe('formatAmount / formatAmountRange', () => {
  it.each([
    [0, '0'],
    [999, '999'],
    [1000, '1\u00a0000'],
    [1234567.5, '1\u00a0234\u00a0567,5'],
    [2150.456, '2\u00a0150,46'],
    [12.1, '12,1'],
    [0.005, '0,01'],
    [1234567.891, '1\u00a0234\u00a0567,89'],
  ])('%d → „%s”', (amount, expected) => {
    expect(formatAmount(amount)).toBe(expected)
  })

  it('opisuje zakres, dolną lub górną granicę', () => {
    expect(formatAmountRange(1000, 5000, 'PLN')).toBe('1\u00a0000 \u2013 5\u00a0000 PLN')
    expect(formatAmountRange(1000, null, 'EUR')).toBe('od 1\u00a0000 EUR')
    expect(formatAmountRange(null, 5000, 'USD')).toBe('do 5\u00a0000 USD')
    expect(formatAmountRange(null, null, 'PLN')).toBe('')
  })
})

describe('formatery szczegółów dokumentu', () => {
  const plain = (value: string) => value.replaceAll(NBSP, ' ')

  it('formatMoney – dwa miejsca po przecinku, opcjonalna waluta, minus U+2212', () => {
    expect(plain(formatMoney(18450))).toBe('18 450,00')
    expect(plain(formatMoney(4243.5))).toBe('4 243,50')
    expect(plain(formatMoney(24000, 'PLN'))).toBe('24 000,00 PLN')
    expect(plain(formatMoney(-1340, 'PLN'))).toBe('−1 340,00 PLN')
  })

  it('daty i godziny po polsku', () => {
    expect(formatDateTimeLong('2026-10-27T09:15:00')).toBe('27 paź 2026, 09:15')
    expect(formatDateTimeShort('2026-10-27T09:15:00')).toBe('27 paź, 09:15')
    expect(formatDayMonth('2026-10-28T08:52:00')).toBe('28 paź')
    expect(formatDateLong('2026-11-10')).toBe('10 lis 2026')
    expect(formatDateLong('2026-10-27T12:10:00')).toBe('27 paź 2026')
  })

  it('formatNip dodaje separatory tylko dla 10 cyfr', () => {
    expect(formatNip('5213456789')).toBe('521-345-67-89')
    expect(formatNip('5831002030')).toBe('583-100-20-30')
    expect(formatNip('123')).toBe('123')
  })

  it('formatFileSize – KB, a od 1024 KB – MB z przecinkiem', () => {
    expect(plain(formatFileSize(248 * 1024))).toBe('248 KB')
    expect(plain(formatFileSize(100))).toBe('1 KB')
    expect(plain(formatFileSize(1023 * 1024))).toBe('1023 KB')
    expect(plain(formatFileSize(1240 * 1024))).toBe('1,2 MB')
    expect(plain(formatFileSize(16 * 1024 * 1024))).toBe('16,0 MB')
  })

  it('getOrganizationBadge – dwie litery pierwszego słowa', () => {
    expect(getOrganizationBadge('Nexora Sp. z o.o.')).toBe('NE')
    expect(getOrganizationBadge('Fluxis Sp. z o.o.')).toBe('FL')
    expect(getOrganizationBadge('  łódzka spółka')).toBe('ŁÓ')
    expect(getOrganizationBadge('"Kvanto" S.A.')).toBe('KV')
  })
})
