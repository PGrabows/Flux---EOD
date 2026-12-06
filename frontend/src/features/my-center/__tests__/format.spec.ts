import { describe, expect, it } from 'vitest'

import { NBSP } from '@/lib/format'

import {
  formatAttentionMeta,
  formatDueLabel,
  formatReceivedLabel,
  formatShortDate,
  formatWaitingLabel,
  getAttentionTimeInfo,
  getDaysUntilDue,
} from '../utils/format'

const asOf = new Date(2026, 10, 18, 10, 0, 0)

describe('formatAttentionMeta', () => {
  it('łączy numer, kontrahenta i kwotę z dwoma miejscami po przecinku', () => {
    expect(
      formatAttentionMeta({
        documentNumber: 'DOC-2026-00183',
        party: 'Nexora Sp. z o.o.',
        amount: 22693.5,
        currency: 'PLN',
      }),
    ).toBe(`DOC-2026-00183 · Nexora Sp. z o.o. · 22${NBSP}693,50${NBSP}PLN`)
  })

  it('bez kwoty pokazuje tylko numer i dział', () => {
    expect(
      formatAttentionMeta({
        documentNumber: 'DOC-2026-00184',
        party: 'Dział prawny',
        currency: 'PLN',
      }),
    ).toBe('DOC-2026-00184 · Dział prawny')
  })
})

describe('etykiety czasu', () => {
  it('termin: dziś, jutro, za N dni i po terminie', () => {
    expect(formatDueLabel(0)).toBe('Dziś')
    expect(formatDueLabel(1)).toBe('Jutro')
    expect(formatDueLabel(2)).toBe('za 2 dni')
    expect(formatDueLabel(-1)).toBe('1 dzień po terminie')
    expect(formatDueLabel(-3)).toBe('3 dni po terminie')
    expect(getDaysUntilDue('2026-11-20', asOf)).toBe(2)
  })

  it('otrzymane: minuty, godziny, wczoraj, dni temu', () => {
    expect(formatReceivedLabel('2026-11-18T10:00:00', asOf)).toBe('przed chwilą')
    expect(formatReceivedLabel('2026-11-18T09:45:00', asOf)).toBe('15 min temu')
    expect(formatReceivedLabel('2026-11-18T08:00:00', asOf)).toBe('2 godz. temu')
    expect(formatReceivedLabel('2026-11-17T23:30:00', asOf)).toBe('wczoraj')
    expect(formatReceivedLabel('2026-11-15T12:00:00', asOf)).toBe('3 dni temu')
  })

  it('oczekiwanie: od dziś, od wczoraj, od N dni', () => {
    expect(formatWaitingLabel('2026-11-18T08:00:00', asOf)).toBe('od dziś')
    expect(formatWaitingLabel('2026-11-17T08:00:00', asOf)).toBe('od wczoraj')
    expect(formatWaitingLabel('2026-11-16T09:30:00', asOf)).toBe('od 2 dni')
  })

  it('data skrócona po polsku', () => {
    expect(formatShortDate('2026-11-20')).toBe('20 lis')
  })
})

describe('getAttentionTimeInfo', () => {
  it('termin w ciągu 2 dni jest pilny; dziś – czerwony, później – bursztynowy', () => {
    expect(getAttentionTimeInfo({ kind: 'due', date: '2026-11-18' }, asOf)).toMatchObject({
      label: 'Dziś',
      tone: 'danger',
      urgent: true,
    })
    expect(getAttentionTimeInfo({ kind: 'due', date: '2026-11-20' }, asOf)).toMatchObject({
      label: 'za 2 dni',
      tone: 'warning',
      urgent: true,
    })
    expect(getAttentionTimeInfo({ kind: 'due', date: '2026-11-17' }, asOf)).toMatchObject({
      tone: 'danger',
      urgent: true,
    })
  })

  it('dalszy termin i pozostałe rodzaje czasu nie są pilne', () => {
    expect(getAttentionTimeInfo({ kind: 'due', date: '2026-11-21' }, asOf)).toMatchObject({
      label: 'za 3 dni',
      tone: 'muted',
      urgent: false,
    })
    expect(getAttentionTimeInfo({ kind: 'date', date: '2026-11-20' }, asOf)).toEqual({
      label: '20 lis',
      tone: 'muted',
      value: '2026-11-20',
      urgent: false,
    })
  })
})
