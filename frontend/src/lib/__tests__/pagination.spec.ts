import { describe, expect, it } from 'vitest'

import { getPageCount, getPaginationItems, paginate } from '../pagination'

describe('paginate / getPageCount', () => {
  it('zwraca elementy wskazanej strony', () => {
    const items = [1, 2, 3, 4, 5, 6, 7]
    expect(paginate(items, 1, 5)).toEqual([1, 2, 3, 4, 5])
    expect(paginate(items, 2, 5)).toEqual([6, 7])
  })

  it('liczy strony z minimum jedną', () => {
    expect(getPageCount(0, 5)).toBe(1)
    expect(getPageCount(5, 5)).toBe(1)
    expect(getPageCount(6, 5)).toBe(2)
    expect(getPageCount(126, 5)).toBe(26)
  })

  it('pusta lista – jedna pusta strona; strona poza zakresem – pusto', () => {
    expect(paginate([], 1, 5)).toEqual([])
    expect(paginate([1, 2], 3, 5)).toEqual([])
  })
})

describe('getPaginationItems', () => {
  it('przy maks. 7 stronach pokazuje wszystkie', () => {
    expect(getPaginationItems(1, 1)).toEqual([1])
    expect(getPaginationItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it.each([
    [1, 26, [1, 2, 3, 'ellipsis', 26]],
    [13, 26, [1, 'ellipsis', 12, 13, 14, 'ellipsis', 26]],
    [26, 26, [1, 'ellipsis', 24, 25, 26]],
    [4, 26, [1, 2, 3, 4, 5, 'ellipsis', 26]],
    [1, 8, [1, 2, 3, 'ellipsis', 8]],
  ])('strona %i z %i', (current, count, expected) => {
    expect(getPaginationItems(current, count)).toEqual(expected)
  })
})
