import { describe, expect, it } from 'vitest'

import { fetchMyCenter } from '../api/myCenter'
import type { AttentionRow } from '../types'
import {
  filterAttentionRowsByType,
  formatUrgentTypesCaption,
  getAttentionFilterOptions,
  getMyCenterKpis,
  searchAttentionRows,
  splitAttentionSections,
  toAttentionRows,
} from '../utils/attention'

async function demoRows(): Promise<AttentionRow[]> {
  const { items, asOf } = await fetchMyCenter()
  return toAttentionRows(items, asOf)
}

describe('toAttentionRows', () => {
  it('wylicza etykiety czasu jak w Figmie', async () => {
    const rows = await demoRows()
    expect(rows.map((row) => row.timeLabel)).toEqual([
      'Dziś',
      'Jutro',
      'za 2 dni',
      '2 godz. temu',
      'od 2 dni',
      '20 lis',
      'wczoraj',
      '3 dni temu',
    ])
    expect(rows.map((row) => row.timeTone).slice(0, 4)).toEqual([
      'danger',
      'warning',
      'warning',
      'muted',
    ])
  })
})

describe('splitAttentionSections', () => {
  it('dzieli sprawy na pilne (3) i pozostałe (5)', async () => {
    const { urgent, other } = splitAttentionSections(await demoRows())
    expect(urgent.map((row) => row.id)).toEqual(['att-001', 'att-002', 'att-003'])
    expect(other).toHaveLength(5)
  })

  it('pilne sortuje od najbliższego terminu', async () => {
    const rows = await demoRows()
    const { urgent } = splitAttentionSections([rows[2]!, rows[0]!, rows[1]!])
    expect(urgent.map((row) => row.id)).toEqual(['att-001', 'att-002', 'att-003'])
  })
})

describe('filtry i wyszukiwanie', () => {
  it('liczniki chipów wynikają z danych', async () => {
    const options = getAttentionFilterOptions(await demoRows())
    expect(options.map((option) => [option.label, option.count])).toEqual([
      ['Wszystkie', 8],
      ['Akceptacje', 1],
      ['Dekretacje', 2],
      ['Wzmianki', 1],
      ['Do uzupełnienia', 2],
      ['Terminy płatności', 1],
      ['Aktualizacje', 1],
    ])
  })

  it('filtr typu zawęża listę', async () => {
    const rows = await demoRows()
    expect(filterAttentionRowsByType(rows, 'decree').map((row) => row.id)).toEqual([
      'att-001',
      'att-006',
    ])
    expect(filterAttentionRowsByType(rows, 'all')).toHaveLength(8)
  })

  it('wyszukuje po tytule, metadanych, opisie i typie bez polskich znaków', async () => {
    const rows = await demoRows()
    const ids = (query: string) => searchAttentionRows(rows, query).map((row) => row.id)
    expect(ids('aneks')).toEqual(['att-008'])
    expect(ids('softlab')).toEqual(['att-002'])
    expect(ids('datavio')).toEqual(['att-003'])
    expect(ids('DOC-2026-00184')).toEqual(['att-005'])
    expect(ids('zgadza sie z zamowieniem')).toEqual(['att-008'])
    expect(ids('wzmianka')).toEqual(['att-004'])
    expect(ids('uslug - nexora')).toEqual(['att-005'])
    expect(ids('   ')).toHaveLength(8)
    expect(ids('nie ma takiej sprawy')).toEqual([])
  })
})

describe('getMyCenterKpis', () => {
  it('liczy KPI z danych demo', async () => {
    expect(getMyCenterKpis(await demoRows())).toEqual({
      total: 8,
      urgent: 3,
      urgentTypes: ['decree', 'completion', 'payment-due'],
      newMentions: 1,
      substitutions: 1,
      substitutedPeople: ['Martę Wiśniewską'],
    })
  })

  it('pusta lista – same zera', () => {
    expect(getMyCenterKpis([])).toMatchObject({ total: 0, urgent: 0, substitutedPeople: [] })
  })
})

describe('formatUrgentTypesCaption', () => {
  it('łączy typy przecinkami i spójnikiem „i”', () => {
    expect(formatUrgentTypesCaption(['decree', 'completion', 'payment-due'])).toBe(
      'dekretacja, uzupełnienie i płatność',
    )
    expect(formatUrgentTypesCaption(['approval', 'decree'])).toBe('akceptacja i dekretacja')
    expect(formatUrgentTypesCaption(['decree'])).toBe('dekretacja')
    expect(formatUrgentTypesCaption([])).toBe('brak pilnych terminów')
  })
})
