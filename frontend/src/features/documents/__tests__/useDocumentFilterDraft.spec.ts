import { describe, expect, it } from 'vitest'

import { useDocumentFilterDraft } from '../composables/useDocumentFilterDraft'
import { createEmptyFilterCriteria } from '../constants'
import { parseAmount } from '../utils/amount'
import type { DocumentFacets } from '../types'

const facets: DocumentFacets = {
  statuses: { draft: 0, 'in-approval': 1, approved: 2, rejected: 0, completed: 0 },
  recipients: [
    { id: 'u-1', name: 'Adam Lis' },
    { id: 'u-2', name: 'Zofia Nowak' },
  ],
}

function setup() {
  return useDocumentFilterDraft(facets)
}

describe('parseAmount', () => {
  it.each([
    ['', null],
    [' ', null],
    ['1,5', 1.5],
    ['12.25', 12.25],
    ['-3', -3],
    [7, 7],
    ['1e400', Number.POSITIVE_INFINITY],
    [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY],
  ] as const)('„%s” → %s', (raw, expected) => {
    expect(parseAmount(raw)).toBe(expected)
  })

  it('tekst niebędący liczbą daje NaN (błąd zamiast cichego null)', () => {
    expect(parseAmount('abc')).toBeNaN()
    expect(parseAmount(Number.NaN)).toBeNaN()
  })
})

describe('useDocumentFilterDraft', () => {
  it('podaje liczniki statusów i odbiorców z serwera; bez danych – pusto', () => {
    const draft = setup()

    draft.setStatus('approved', true)
    expect(draft.statusCounts.value).toEqual(facets.statuses)
    expect(draft.recipientOptions.value).toEqual([
      { value: 'u-1', label: 'Adam Lis' },
      { value: 'u-2', label: 'Zofia Nowak' },
    ])

    const loading = useDocumentFilterDraft(undefined)
    expect(loading.statusCounts.value).toBeUndefined()
    expect(loading.recipientOptions.value).toEqual([])
  })

  it('odbiorca jest wybierany po id; nieznane id czyści pole', () => {
    const draft = setup()

    draft.setRecipient('u-1')
    expect(draft.draft.value.recipient).toEqual({ id: 'u-1', name: 'Adam Lis' })
    draft.setRecipient('Nieznany')
    expect(draft.draft.value.recipient).toBeNull()
  })

  it('rodzaj waliduje wartość i zawsze czyści podtyp; podtyp musi pasować do rodzaju', () => {
    const draft = setup()

    draft.setSubtype('vat')
    expect(draft.draft.value.subtype).toBeNull()

    draft.setType('invoice')
    expect(draft.subtypeOptions.value.map((option) => option.value)).toEqual([
      'vat',
      'cost',
      'correction',
      'proforma',
    ])
    draft.setSubtype('lease')
    expect(draft.draft.value.subtype).toBeNull()
    draft.setSubtype('vat')
    expect(draft.draft.value.subtype).toBe('vat')

    draft.setType('invoice')
    expect(draft.draft.value.subtype).toBeNull()
    draft.setType('')
    expect(draft.draft.value.type).toBeNull()
    draft.setType('nieznany')
    expect(draft.draft.value.type).toBeNull()
  })

  it('niepoprawna data pokazuje błąd zamiast cicho znikać; puste pole czyści granicę', () => {
    const draft = setup()

    draft.setRegisteredFrom('2026-10-01')
    draft.setRegisteredTo('2026-02-30')
    expect(draft.draft.value).toMatchObject({
      registeredFrom: '2026-10-01',
      registeredTo: '2026-02-30',
    })
    expect(draft.errors.value.registeredAt).toBe('Podaj poprawną datę (RRRR-MM-DD)')
    expect(draft.isValid.value).toBe(false)

    draft.setRegisteredTo('275760-01-01')
    expect(draft.errors.value.registeredAt).toBe('Podaj poprawną datę (RRRR-MM-DD)')

    draft.setRegisteredTo('  ')
    expect(draft.draft.value.registeredTo).toBeNull()
    expect(draft.isValid.value).toBe(true)
  })

  it('kwota nieskończona lub nieliczbowa pokazuje błąd; zbyt duża kwota też', () => {
    const draft = setup()

    draft.setValueMin('1e400')
    expect(draft.errors.value.value).toBe('Podaj poprawną kwotę')
    expect(draft.isValid.value).toBe(false)

    draft.setValueMin('abc')
    expect(draft.errors.value.value).toBe('Podaj poprawną kwotę')

    draft.setValueMin('2e12')
    expect(draft.errors.value.value).toBe('Kwota jest zbyt duża')

    draft.setValueMin('10,555')
    expect(draft.errors.value.value).toBe('Podaj kwotę z najwyżej 2 miejscami po przecinku')
    draft.setValueMin('1234567,89')
    expect(draft.isValid.value).toBe(true)

    draft.setValueMin('')
    expect(draft.validation.value.success).toBe(true)
  })

  it('waluta przyjmuje tylko znane wartości', () => {
    const draft = setup()

    draft.setCurrency('GBP')
    expect(draft.draft.value.currency).toBe('PLN')
    draft.setCurrency('EUR')
    expect(draft.draft.value.currency).toBe('EUR')
  })

  it('zgłasza błędy zakresów i blokuje zastosowanie', () => {
    const draft = setup()
    expect(draft.isValid.value).toBe(true)
    expect(draft.errors.value).toEqual({})

    draft.setRegisteredFrom('2026-10-31')
    draft.setRegisteredTo('2026-10-01')
    expect(draft.errors.value.registeredAt).toBe('Data „od” nie może być późniejsza niż „do”')
    expect(draft.isValid.value).toBe(false)

    draft.setRegisteredTo('')
    draft.setValueMin('500')
    draft.setValueMax('100')
    expect(draft.errors.value).toEqual({ value: 'Wartość „od” nie może być większa niż „do”' })

    draft.setValueMin('-1')
    expect(draft.errors.value.value).toBe('Wartość nie może być ujemna')

    draft.setValueMin('')
    expect(draft.isValid.value).toBe(true)
  })

  it('zastosowany odbiorca spoza danych jest dołączany do opcji', () => {
    const draft = setup()

    const former = { id: 'u-9', name: 'Były Pracownik' }
    draft.reset({ ...createEmptyFilterCriteria(), recipient: former })
    draft.setRecipient('u-1')
    draft.setRecipient('u-9')
    expect(draft.draft.value.recipient).toEqual(former)
    expect(draft.recipientOptions.value).toHaveLength(3)
  })

  it('podtyp niezgodny z rodzajem (np. z zastosowanych filtrów) daje błąd', () => {
    const draft = setup()

    draft.reset({ ...createEmptyFilterCriteria(), type: 'contract', subtype: 'vat' })
    expect(draft.errors.value.subtype).toBe('Podtyp nie pasuje do rodzaju dokumentu')
    draft.reset({ ...createEmptyFilterCriteria(), subtype: 'vat' })
    expect(draft.isValid.value).toBe(false)
  })

  it('reset kopiuje zastosowane kryteria, clear przywraca puste', () => {
    const draft = setup()
    const applied = { ...createEmptyFilterCriteria(), statuses: ['draft' as const] }

    draft.reset(applied)
    draft.setStatus('rejected', true)
    expect(applied.statuses).toEqual(['draft'])
    expect(draft.draft.value.statuses).toEqual(['draft', 'rejected'])

    // T8: limit długości frazy kontrahenta.
    draft.setContractorQuery('x'.repeat(150))
    expect(draft.draft.value.contractorQuery).toHaveLength(100)
    expect(draft.isValid.value).toBe(true)

    draft.clear()
    expect(draft.draft.value).toEqual(createEmptyFilterCriteria())
  })
})
