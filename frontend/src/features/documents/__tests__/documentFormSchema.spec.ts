import { describe, expect, it } from 'vitest'

import { createDocumentFormSchema, type DocumentFormValues } from '../documentFormSchema'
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

  it('pusty formularz: komunikaty po polsku dla każdego pola wymaganego', () => {
    const errors = errorsOf({
      type: '',
      subtype: '',
      registeredAt: '',
      number: '',
      archiveNumber: '',
      recipient: '',
      description: ' ',
      netAmount: '',
      poCode: '',
      poAmount: '',
      paymentDueDate: '',
      budgetCode: '',
      seller: '',
      buyer: '',
    })
    expect(errors).toEqual({
      type: 'Wybierz rodzaj dokumentu',
      subtype: 'Wybierz podtyp',
      registeredAt: 'Podaj datę rejestracji',
      number: 'Podaj numer dokumentu',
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
  })

  it('kontroluje format i unikalność numeru dokumentu (P11)', () => {
    expect(errorsOf({ number: 'DOC-26-1' }).number).toBe('Numer w formacie DOC-RRRR-NNNNN')
    expect(errorsOf({ number: 'DOC-2026-00183' }).number).toBe(
      'Dokument o tym numerze już istnieje',
    )
  })

  it('podtyp musi pasować do rodzaju', () => {
    expect(errorsOf({ type: 'contract', subtype: 'cost' }).subtype).toBe(
      'Podtyp nie pasuje do rodzaju dokumentu',
    )
  })

  it('kwoty: niepoprawne i zerowe są odrzucane', () => {
    expect(errorsOf({ netAmount: 'abc' }).netAmount).toBe('Podaj kwotę większą od zera')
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
