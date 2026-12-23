import { describe, expect, it } from 'vitest'

import {
  createDocumentFormSchema,
  createEmptyDocumentForm,
  type DocumentFormValues,
} from '../documentFormSchema'
import { FORM_CONTEXT, validFormValues } from './documentFormFixtures'

const schema = createDocumentFormSchema(FORM_CONTEXT)

/** Pierwszy komunikat dla każdego pola z błędem. */
function errorsOf(values: Partial<DocumentFormValues>): Record<string, string> {
  const result = schema.safeParse({ ...validFormValues(), ...values })
  const errors: Record<string, string> = {}
  for (const issue of result.error?.issues ?? []) {
    errors[String(issue.path[0])] ??= issue.message
  }
  return errors
}

describe('createDocumentFormSchema', () => {
  it('przepuszcza poprawne dane z makiety', () => {
    expect(errorsOf({})).toEqual({})
  })

  const EMPTY = createEmptyDocumentForm()

  it('pusta faktura: komunikaty po polsku dla każdego pola wymaganego', () => {
    expect(errorsOf({ ...EMPTY, type: 'invoice', description: ' ' })).toEqual({
      subtype: 'Wybierz podtyp',
      archiveNumber: 'Podaj numer archiwalny',
      recipient: 'Wybierz odbiorcę',
      description: 'Podaj opis dokumentu',
      netAmount: 'Podaj wartość netto',
      poCode: 'Podaj numer PO',
      poAmount: 'Podaj wartość PO',
      paymentDueDate: 'Podaj termin płatności',
      budgetCode: 'Wybierz budżet',
      seller: 'Podaj sprzedawcę',
      buyer: 'Podaj nabywcę',
    })
    expect(errorsOf(EMPTY).type).toBe('Wybierz rodzaj dokumentu')
  })

  it('poza fakturą finanse i kontrahenci są opcjonalni, ale kwoty nie mogą być niepełne', () => {
    const regulation = {
      ...EMPTY,
      type: 'regulation',
      subtype: 'work-rules',
      archiveNumber: 'ARCH/1',
      recipient: 'Michał Zawadzki',
      description: 'Regulamin',
    }
    expect(errorsOf(regulation)).toEqual({})
    expect(errorsOf({ ...regulation, poAmount: '100' })).toEqual({
      netAmount: 'Podaj wartość netto',
      poCode: 'Podaj numer PO',
    })
  })

  it('bez listy budżetów kod jest opcjonalny, a sprawdzany jest tylko jego format', () => {
    const withoutBudgets = createDocumentFormSchema({ ...FORM_CONTEXT, budgets: null })
    const check = (budgetCode: string) =>
      withoutBudgets
        .safeParse({ ...validFormValues(), budgetCode })
        .error?.issues.map((issue) => issue.message)
    expect(check('')).toBeUndefined()
    expect(check('IT-2027-10')).toBeUndefined()
    expect(check('budżet IT')).toEqual(['Kod budżetu w formacie FIN-RRRR-NN'])
  })

  it('tytuł jest wymagany tylko przy edycji', () => {
    expect(errorsOf({ title: '' })).toEqual({})
    const edit = createDocumentFormSchema({ ...FORM_CONTEXT, titleRequired: true })
    expect(edit.safeParse(validFormValues()).error?.issues[0]?.message).toBe('Podaj tytuł')
  })

  it('podtyp musi pasować do rodzaju', () => {
    expect(errorsOf({ type: 'contract', subtype: 'cost' }).subtype).toBe(
      'Podtyp nie pasuje do rodzaju dokumentu',
    )
  })

  it('kwoty: niepoprawne i zerowe są odrzucane', () => {
    expect(errorsOf({ netAmount: 'abc' }).netAmount).toBe('Podaj kwotę większą od zera')
    expect(errorsOf({ netAmount: '1,005' }).netAmount).toBe(
      'Podaj kwotę z najwyżej 2 miejscami po przecinku',
    )
    expect(errorsOf({ netAmount: '900 000 000 000', poAmount: '' }).netAmount).toBe(
      'Kwota jest zbyt duża',
    )
    expect(errorsOf({ netAmount: '0' }).netAmount).toBe('Podaj kwotę większą od zera')
    expect(errorsOf({ poCode: 'PO-1' }).poCode).toBe('Numer PO w formacie PO-RRRR-NNNN')
  })

  it('wartość PO mniejsza niż brutto blokuje (P9), równa – nie', () => {
    expect(errorsOf({ poAmount: '22 000' }).poAmount).toBe(
      'Wartość PO nie może być mniejsza niż wartość brutto',
    )
    expect(errorsOf({ poAmount: '22 693,50' })).toEqual({})
  })

  it('przekroczenie budżetu wymaga uzasadnienia', () => {
    expect(errorsOf({ budgetCode: 'FIN-2026-02' }).overrunJustification).toBe(
      'Podaj uzasadnienie przekroczenia budżetu',
    )
    expect(errorsOf({ budgetCode: 'FIN-2026-02', overrunJustification: 'Pilne' })).toEqual({})
    // P2: tylko PLN.
    expect(errorsOf({ budgetCode: 'FIN-2026-02', currency: 'EUR' })).toEqual({})
  })

  it('reguły międzypolowe działają, gdy inne pola są puste', () => {
    const errors = errorsOf({ type: '', budgetCode: 'FIN-2026-02' })
    expect(errors.overrunJustification).toBeDefined()
  })

  it('kontrahenci tylko ze słownika (P10), odbiorca z listy', () => {
    expect(errorsOf({ seller: 'Nieznana firma' }).seller).toBe('Wybierz kontrahenta ze słownika')
    expect(errorsOf({ recipient: 'Ktoś' }).recipient).toBe('Wybierz odbiorcę')
  })
})
