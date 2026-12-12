import { describe, expect, it } from 'vitest'

import { matchesSearchTerms, normalizeForSearch, splitSearchTerms } from '@/lib/search'

describe('normalizeForSearch', () => {
  it('usuwa diakrytyki (także ł/Ł), ujednolica myślniki, zmniejsza litery i przycina', () => {
    expect(normalizeForSearch('  Łódź – Zażółć‐gęślą—JAŹŃ ')).toBe('lodz - zazolc-gesla-jazn')
  })
})

describe('normalizeForSearch – białe znaki', () => {
  it('scala spacje, tabulatory i twarde spacje', () => {
    expect(normalizeForSearch('Urlop\u00a0 na\t\nżądanie')).toBe('urlop na zadanie')
  })
})

describe('splitSearchTerms / matchesSearchTerms', () => {
  it('dzieli frazę na znormalizowane słowa; same spacje → brak słów', () => {
    expect(splitSearchTerms('  Zaświadczenie\u00a0 o  ZAROBKACH ')).toEqual([
      'zaswiadczenie',
      'o',
      'zarobkach',
    ])
    expect(splitSearchTerms(' \u00a0 ')).toEqual([])
  })

  it('każde słowo musi wystąpić w którymś polu, kolejność dowolna', () => {
    const fields = ['Zaświadczenia', 'Zaświadczenie o zatrudnieniu, zarobkach lub wymiarze urlopu.']
    expect(matchesSearchTerms(splitSearchTerms('zaswiadczenie o zarobkach'), fields)).toBe(true)
    expect(matchesSearchTerms(splitSearchTerms('urlopu zaświadczenia'), fields)).toBe(true)
    expect(matchesSearchTerms(splitSearchTerms('zaświadczenie BHP'), fields)).toBe(false)
    expect(matchesSearchTerms([], fields)).toBe(true)
  })
})
