import { describe, expect, it, vi } from 'vitest'

import { ERP_REQUEST_FORM_TYPES } from '../../request-form-types'
import { erpRequestCategorySchema } from '../../schemas'
import { fetchErpRequestCatalog, parseRequestCatalog } from '../api'
import { REQUEST_CATALOG_CATEGORY_GROUPS, REQUEST_CATALOG_FILTERS } from '../constants'
import { requestCatalogDataSchema } from '../schemas'
import type { RequestCatalogItem } from '../types'
import {
  filterRequestCatalog,
  formatRequestTypeCount,
  formatRequestProcess,
  formatRequestSla,
  groupRequestCatalog,
  parseRequestCatalogFilter,
} from '../utils'

const titles = (items: readonly RequestCatalogItem[]) => items.map((item) => item.title)

describe('Katalog wniosków ERP – dane demo', () => {
  it('grupy, liczniki i karty odpowiadają Figmie', async () => {
    const { items } = await fetchErpRequestCatalog()
    const groups = groupRequestCatalog(items)

    expect(groups.map((group) => [group.title, group.cards.length])).toEqual([
      ['Urlopy i nieobecności', 3],
      ['Dane osobowe i informacje kadrowe', 4],
      ['BHP i IdeaBox', 2],
    ])
    expect(
      groups.flatMap((group) =>
        group.cards.map((card) => [card.title, card.processLabel, card.tone]),
      ),
    ).toEqual([
      ['Wniosek urlopowy', 'Akceptacja: przełożony · ok. 1 dzień', 'blue'],
      ['Urlop na żądanie', 'Akceptacja: przełożony · tego samego dnia', 'blue'],
      ['Urlop okolicznościowy', 'Akceptacja: HR · ok. 2 dni', 'blue'],
      ['Zmiana danych osobowych', 'Akceptacja: HR · ok. 3 dni', 'violet'],
      ['Powiadomienie osoby bliskiej', 'Akceptacja: HR · ok. 1 dzień', 'violet'],
      ['Rejestracja członka rodziny', 'Akceptacja: HR · ok. 3 dni', 'violet'],
      ['Zaświadczenia', 'Realizacja: HR · ok. 2 dni', 'violet'],
      ['Alert BHP', 'Powiadomienie: inspektor BHP · natychmiast', 'amber'],
      ['IdeaBox', 'Ocena: komisja IdeaBox · cykl miesięczny', 'green'],
    ])
    expect(groups[0]!.cards[0]).toMatchObject({
      type: 'leave',
      description: 'Urlop wypoczynkowy, bezpłatny lub na opiekę nad dzieckiem.',
      to: { name: 'erp-request-form', params: { type: 'leave' } },
    })
  })

  it('katalog obejmuje wszystkie rodzaje formularzy poza korektą czasu pracy', async () => {
    const { items } = await fetchErpRequestCatalog()
    expect(items.map((item) => item.type)).toEqual(
      ERP_REQUEST_FORM_TYPES.filter((type) => type !== 'work-time-correction'),
    )
  })

  it('każda kategoria wniosku należy do grupy i do chipu filtra', () => {
    for (const category of erpRequestCategorySchema.options) {
      expect(REQUEST_CATALOG_CATEGORY_GROUPS[category], category).toBeDefined()
      expect(
        REQUEST_CATALOG_FILTERS.filter((option) => option.categories?.includes(category)),
        category,
      ).toHaveLength(1)
    }
  })
})

describe('schemat katalogu', () => {
  const item = {
    type: 'leave',
    category: 'leave',
    title: 'Wniosek urlopowy',
    description: 'Opis',
    process: { kind: 'approval', actor: 'supervisor', sla: { kind: 'days', days: 1 } },
  }
  const parse = (items: unknown[]) => requestCatalogDataSchema.safeParse({ items }).success

  it('przyjmuje poprawny rodzaj', () => {
    expect(parse([item])).toBe(true)
  })

  it.each([
    ['nieznany rodzaj formularza', { ...item, type: 'generic' }],
    ['nieznana kategoria', { ...item, category: 'payroll' }],
    ['pusty tytuł', { ...item, title: '' }],
    ['nieznany krok', { ...item, process: { ...item.process, kind: 'sign' } }],
    ['nieznana osoba', { ...item, process: { ...item.process, actor: 'ceo' } }],
    ['0 dni', { ...item, process: { ...item.process, sla: { kind: 'days', days: 0 } } }],
    ['ułamek dni', { ...item, process: { ...item.process, sla: { kind: 'days', days: 1.5 } } }],
    ['nieznany czas', { ...item, process: { ...item.process, sla: { kind: 'weekly' } } }],
  ])('odrzuca: %s', (_name, invalid) => {
    expect(parse([invalid])).toBe(false)
  })

  it('odrzuca zduplikowany rodzaj', () => {
    expect(parse([item, { ...item, title: 'Inny' }])).toBe(false)
  })
})

describe('formatowanie ścieżki obsługi', () => {
  it.each([
    [{ kind: 'days', days: 1 } as const, 'ok. 1 dzień'],
    [{ kind: 'days', days: 2 } as const, 'ok. 2 dni'],
    [{ kind: 'days', days: 5 } as const, 'ok. 5 dni'],
    [{ kind: 'same-day' } as const, 'tego samego dnia'],
    [{ kind: 'immediate' } as const, 'natychmiast'],
    [{ kind: 'monthly-cycle' } as const, 'cykl miesięczny'],
  ])('%o → %s', (sla, expected) => {
    expect(formatRequestSla(sla)).toBe(expected)
  })

  it('składa krok, osobę i czas', () => {
    expect(
      formatRequestProcess({ kind: 'fulfilment', actor: 'hr', sla: { kind: 'days', days: 2 } }),
    ).toBe('Realizacja: HR · ok. 2 dni')
  })
})

describe('filtrowanie katalogu', () => {
  it('chip zawęża do kategorii; „Kadry” obejmuje dane osobowe i kadry', async () => {
    const { items } = await fetchErpRequestCatalog()
    expect(filterRequestCatalog(items, '', 'all')).toHaveLength(9)
    expect(titles(filterRequestCatalog(items, '', 'leave'))).toEqual([
      'Wniosek urlopowy',
      'Urlop na żądanie',
      'Urlop okolicznościowy',
    ])
    expect(filterRequestCatalog(items, '', 'hr')).toHaveLength(4)
    expect(titles(filterRequestCatalog(items, '', 'bhp'))).toEqual(['Alert BHP'])
    expect(titles(filterRequestCatalog(items, '', 'ideabox'))).toEqual(['IdeaBox'])
  })

  it('szuka w tytule i opisie bez polskich znaków i wielkości liter', async () => {
    const { items } = await fetchErpRequestCatalog()
    expect(titles(filterRequestCatalog(items, 'ZADANIE', 'all'))).toEqual(['Urlop na żądanie'])
    expect(titles(filterRequestCatalog(items, 'slub', 'all'))).toEqual(['Urlop okolicznościowy'])
    expect(titles(filterRequestCatalog(items, '  zarobkach ', 'all'))).toEqual(['Zaświadczenia'])
    expect(filterRequestCatalog(items, 'xyz', 'all')).toEqual([])
  })

  it('łączy wyszukiwanie z chipem; grupy bez wyników znikają', async () => {
    const { items } = await fetchErpRequestCatalog()
    expect(titles(filterRequestCatalog(items, 'urlop', 'hr'))).toEqual(['Zaświadczenia'])
    expect(filterRequestCatalog(items, 'urlop', 'bhp')).toEqual([])
    const groups = groupRequestCatalog(filterRequestCatalog(items, 'dziecka', 'all'))
    expect(groups.map((group) => [group.id, group.cards.length])).toEqual([
      ['leave', 1],
      ['hr', 1],
    ])
  })

  it('parsuje `?category=`; nieznana wartość → Wszystkie', () => {
    expect(parseRequestCatalogFilter('bhp')).toBe('bhp')
    expect(parseRequestCatalogFilter('personal-data')).toBe('all')
    expect(parseRequestCatalogFilter(['bhp'])).toBe('all')
    expect(parseRequestCatalogFilter(undefined)).toBe('all')
  })
})

describe('tolerancyjne parsowanie katalogu', () => {
  const valid = {
    type: 'leave',
    category: 'leave',
    title: 'Wniosek urlopowy',
    description: 'Opis',
    process: { kind: 'approval', actor: 'supervisor', sla: { kind: 'days', days: 1 } },
  }

  it('pomija nieznane i niepoprawne pozycje z ostrzeżeniem, resztę zachowuje', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const data = parseRequestCatalog({
      items: [
        { ...valid, type: 'overtime' },
        valid,
        { ...valid, type: 'ideabox', category: 'ideabox', title: '' },
        { ...valid, type: 'bhp-alert', category: 'bhp', title: 'Alert BHP' },
      ],
    })
    expect(data.items.map((item) => item.type)).toEqual(['leave', 'bhp-alert'])
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })

  it('niepoprawna koperta i zduplikowany rodzaj (po odfiltrowaniu) to błąd', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(() => parseRequestCatalog({ items: 'x' })).toThrow()
    expect(() => parseRequestCatalog(null)).toThrow()
    expect(() => parseRequestCatalog({ items: [valid, { ...valid, title: 'Inny' }] })).toThrow()
    // Duplikat odrzuconej pozycji nie jest duplikatem.
    expect(
      parseRequestCatalog({ items: [valid, { ...valid, description: '' }] }).items,
    ).toHaveLength(1)
    warn.mockRestore()
  })
})

describe('liczba wyników i wyszukiwanie po słowach', () => {
  it.each([
    [0, '0 rodzajów wniosków'],
    [1, '1 rodzaj wniosku'],
    [2, '2 rodzaje wniosków'],
    [5, '5 rodzajów wniosków'],
    [22, '22 rodzaje wniosków'],
  ])('%i → %s', (count, expected) => {
    expect(formatRequestTypeCount(count)).toBe(expected)
  })

  it('każde słowo frazy w tytule lub opisie; białe znaki (NBSP) scalane', async () => {
    const { items } = await fetchErpRequestCatalog()
    expect(titles(filterRequestCatalog(items, 'zaswiadczenie o zarobkach', 'all'))).toEqual([
      'Zaświadczenia',
    ])
    expect(titles(filterRequestCatalog(items, 'urlop  żądanie', 'all'))).toEqual([
      'Urlop na żądanie',
    ])
    expect(filterRequestCatalog(items, '    ', 'all')).toHaveLength(9)
    expect(filterRequestCatalog(items, 'urlop bhp', 'all')).toEqual([])
  })
})
