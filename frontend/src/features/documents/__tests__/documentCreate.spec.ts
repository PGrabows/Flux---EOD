import { describe, expect, it } from 'vitest'

import {
  createEmptyDocumentForm,
  type DocumentFormValues,
  getRequiredFields,
} from '../documentFormSchema'
import { documentDetailsSchema } from '../schemas'
import {
  calculateGross,
  calculatePoRemaining,
  getBudgetCheck,
  parseFormAmount,
} from '../utils/amount'
import {
  buildNewDocument,
  getContractorDirectory,
  getRecipientDirectory,
  getRegistrationReadiness,
} from '../utils/documentCreate'
import { FLUXIS, FORM_BUDGETS, FORM_CONTEXT, NEXORA, validFormValues } from './documentFormFixtures'

describe('parseFormAmount', () => {
  it('przyjmuje separator tysięcy (spacja, twarda spacja) i przecinek dziesiętny', () => {
    expect(parseFormAmount('18 450,00')).toBe(18450)
    expect(parseFormAmount('24 000,5')).toBe(24000.5)
    expect(parseFormAmount('1306.5')).toBe(1306.5)
  })

  it('puste pole → null, tekst → NaN', () => {
    expect(parseFormAmount('  ')).toBeNull()
    expect(parseFormAmount('abc')).toBeNaN()
  })
})

describe('wyliczenia kwot', () => {
  it('brutto = netto × (1 + VAT), zaokrąglone do groszy', () => {
    expect(calculateGross(18450, 23)).toBe(22693.5)
    expect(calculateGross(100, 0)).toBe(100)
    expect(calculateGross(0.1, 23)).toBe(0.12)
    expect(calculateGross(null, 23)).toBeNull()
    expect(calculateGross(Number.NaN, 23)).toBeNull()
  })

  it('zaokrągla połówki grosza w górę tak jak serwer', () => {
    expect(calculateGross(1.5, 23)).toBe(1.85)
    expect(calculateGross(100.5, 5)).toBe(105.53)
    expect(calculateGross(11006.05, 23)).toBe(13537.44)
  })

  it('pozostało z PO = wartość PO − brutto', () => {
    expect(calculatePoRemaining(24000, 22693.5)).toBe(1306.5)
    expect(calculatePoRemaining(null, 22693.5)).toBeNull()
    expect(calculatePoRemaining(24000, null)).toBeNull()
  })
})

describe('getBudgetCheck', () => {
  it('w budżecie: pozostanie po rejestracji', () => {
    expect(getBudgetCheck(22693.5, { limit: 120000, remaining: 60750 }, 'PLN')).toEqual({
      limit: 120000,
      remaining: 60750,
      after: 38056.5,
      exceeded: false,
      exceededBy: null,
    })
  })

  it('przekroczenie: kwota przekroczenia', () => {
    const check = getBudgetCheck(22693.5, { limit: 80000, remaining: 12500 }, 'PLN')
    expect(check?.exceeded).toBe(true)
    expect(check?.exceededBy).toBe(10193.5)
  })

  it('brutto równe pozostałej kwocie nie jest przekroczeniem', () => {
    const check = getBudgetCheck(12500, { limit: 80000, remaining: 12500 }, 'PLN')
    expect(check).toMatchObject({ exceeded: false, after: 0, exceededBy: null })
  })

  it('bez budżetu – null; inna waluta niż PLN – bez kontroli (P2)', () => {
    expect(getBudgetCheck(22693.5, null, 'PLN')).toBeNull()
    expect(getBudgetCheck(99999, { limit: 80000, remaining: 12500 }, 'EUR')).toMatchObject({
      exceeded: false,
      after: null,
    })
  })
})

describe('getRegistrationReadiness', () => {
  const readinessOf = (
    changes: Partial<DocumentFormValues>,
    invalid: string[] = [],
    attachmentsCount = 0,
  ) => {
    const values = { ...validFormValues(), ...changes }
    return getRegistrationReadiness(
      values,
      new Set(invalid),
      getRequiredFields(values, FORM_CONTEXT),
      attachmentsCount,
    )
  }
  const sectionsOf = (readiness: ReturnType<typeof readinessOf>) =>
    readiness.sections.map((section) => [section.label, section.complete])

  it('poprawna faktura: wszystkie wymagane pola, załączniki opcjonalne', () => {
    const readiness = readinessOf({})
    expect(readiness).toMatchObject({ done: 14, total: 14 })
    expect(sectionsOf(readiness)).toEqual([
      ['Informacje o dokumencie', true],
      ['Dane finansowe', true],
      ['Kontrahenci', true],
      ['Załączniki (opcjonalnie)', false],
    ])
  })

  it('przekroczenie budżetu dolicza uzasadnienie', () => {
    const readiness = readinessOf(
      { budgetCode: 'FIN-2026-02' },
      ['overrunJustification', 'seller'],
      2,
    )
    expect(readiness).toMatchObject({ done: 13, total: 15 })
    expect(readiness.sections.map((section) => section.complete)).toEqual([
      true,
      false,
      false,
      true,
    ])
  })

  it('regulamin bez kwot i kontrahentów: te sekcje są opcjonalne', () => {
    const readiness = readinessOf({
      ...createEmptyDocumentForm(),
      type: 'regulation',
      subtype: 'work-rules',
      archiveNumber: 'A',
      recipient: 'Michał Zawadzki',
      description: 'Opis',
    })
    expect(readiness).toMatchObject({ done: 5, total: 5 })
    expect(sectionsOf(readiness)).toEqual([
      ['Informacje o dokumencie', true],
      ['Dane finansowe (opcjonalnie)', false],
      ['Kontrahenci (opcjonalnie)', false],
      ['Załączniki (opcjonalnie)', false],
    ])
  })
})

describe('słowniki', () => {
  it('odbiorcy i kontrahenci są unikalni i posortowani po polsku', () => {
    expect(
      getRecipientDirectory([
        { recipient: { name: 'Żaneta Nowak', department: 'IT' } },
        { recipient: { name: 'Adam Łoś', department: 'Zarząd' } },
        { recipient: { name: 'Żaneta Nowak', department: 'Inny' } },
      ]),
    ).toEqual([
      { id: 'Adam Łoś', name: 'Adam Łoś', department: 'Zarząd' },
      { id: 'Żaneta Nowak', name: 'Żaneta Nowak', department: 'IT' },
    ])
    expect(
      getContractorDirectory([
        { name: 'Nexora Sp. z o.o.', nip: '5213456784' },
        { name: 'Fluxis Sp. z o.o.', nip: '5831002033' },
        { name: 'Nexora Sp. z o.o.', nip: '5213456784' },
      ]).map((entry) => entry.name),
    ).toEqual(['Fluxis Sp. z o.o.', 'Nexora Sp. z o.o.'])
  })
})

describe('buildNewDocument', () => {
  const ctx = {
    id: 'doc-00185',
    number: 'DOC-2026-00190',
    now: new Date(2026, 10, 7, 9, 30, 0),
    actor: { name: 'Jan Kowalski', department: 'Administracja' },
    recipient: { id: 'x', name: 'Michał Zawadzki', department: 'Dział IT' },
    seller: NEXORA,
    buyer: FLUXIS,
    budget: FORM_BUDGETS[0]!,
    attachments: [
      {
        id: 'att-1',
        file: new File(['%PDF'], 'FV_10_2026_0457.pdf'),
        fileName: 'FV_10_2026_0457.pdf',
        mimeType: 'application/pdf' as const,
        sizeBytes: 253952,
      },
    ],
  }

  it('buduje dokument w akceptacji, zgodny ze schematem szczegółów', () => {
    const document = documentDetailsSchema.parse(buildNewDocument(validFormValues(), ctx))

    expect(document).toMatchObject({
      id: 'doc-00185',
      title: 'Faktura DOC-2026-00190',
      number: 'DOC-2026-00190',
      status: 'in-approval',
      registeredAt: '2026-11-07',
      registeredDateTime: '2026-11-07T09:30:00',
      contractor: { name: 'Nexora Sp. z o.o.', nip: '5213456784' },
      value: { amount: 22693.5, currency: 'PLN' },
    })
    expect(document.finance).toEqual({
      netAmount: 18450,
      vatRate: 23,
      vatAmount: 4243.5,
      grossAmount: 22693.5,
      currency: 'PLN',
      paymentDueDate: '2026-11-10',
      purchaseOrder: { code: 'PO-2026-0312', amount: 24000, remaining: 1306.5 },
      budget: {
        code: 'FIN-2026-01',
        name: 'Oprogramowanie i licencje',
        remainingAfterPosting: 38056.5,
      },
    })
    expect(document.parties.map((party) => party.role)).toEqual(['seller', 'buyer'])
    expect(document.workflow.map((step) => step.state)).toEqual(['completed', 'current', 'pending'])
    expect(document.attachments[0]).toMatchObject({
      fileName: 'FV_10_2026_0457.pdf',
      uploadedBy: 'Jan Kowalski',
    })
    expect(document.history).toEqual([
      expect.objectContaining({ text: 'Zarejestrowano dokument', note: null }),
    ])
  })

  it('regulamin: bez finansów i kontrahentów, z własnym tytułem', () => {
    const values = {
      ...createEmptyDocumentForm(),
      type: 'regulation',
      subtype: 'work-rules',
      title: 'Regulamin pracy 2026',
      archiveNumber: 'A',
      description: 'Opis',
    }
    const document = documentDetailsSchema.parse(
      buildNewDocument(values, { ...ctx, seller: undefined, buyer: undefined, budget: null }),
    )
    expect(document).toMatchObject({
      title: 'Regulamin pracy 2026',
      finance: null,
      value: null,
      contractor: null,
      parties: [],
    })
  })

  it('przy przekroczeniu budżetu zapisuje uzasadnienie w historii', () => {
    const values = {
      ...validFormValues(),
      budgetCode: 'FIN-2026-02',
      overrunJustification: '  Pilne wdrożenie  ',
    }
    const document = documentDetailsSchema.parse(
      buildNewDocument(values, { ...ctx, budget: FORM_BUDGETS[1]! }),
    )
    expect(document.finance?.budget?.remainingAfterPosting).toBe(-10193.5)
    expect(document.history[0]).toMatchObject({
      text: 'Zarejestrowano dokument z przekroczeniem budżetu',
      note: 'Pilne wdrożenie',
    })
  })
})
