import { describe, expect, it } from 'vitest'

import { NBSP } from '@/lib/format'

import {
  formatProcessDate,
  formatProcessMeta,
  formatStepCount,
  formatStepSla,
} from '../utils/format'

describe('processes/format', () => {
  it('odmienia liczbę etapów', () => {
    expect(formatStepCount(0)).toBe('0 etapów')
    expect(formatStepCount(1)).toBe('1 etap')
    expect(formatStepCount(4)).toBe('4 etapy')
    expect(formatStepCount(6)).toBe('6 etapów')
    expect(formatStepCount(12)).toBe('12 etapów')
    expect(formatStepCount(22)).toBe('22 etapy')
    expect(formatStepCount(25)).toBe('25 etapów')
  })

  it('opisuje pozycję listy z liczbą dokumentów po polsku', () => {
    expect(formatProcessMeta(3, 1)).toBe('3 etapy · 1 w obiegu')
    expect(formatProcessMeta(6, 1200)).toBe(`6 etapów · 1${NBSP}200 w obiegu`)
  })

  it('formatuje termin etapu i datę zmiany', () => {
    expect(formatStepSla(null)).toBe('—')
    expect(formatStepSla(1)).toBe('do 1 dnia')
    expect(formatStepSla(5)).toBe('do 5 dni')
    expect(formatProcessDate('2026-10-02')).toBe('2 paź 2026')
  })
})
