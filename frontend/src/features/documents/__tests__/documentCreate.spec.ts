import { describe, expect, it } from 'vitest'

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
import { FORM_BUDGETS, validFormValues } from './documentFormFixtures'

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
  it('wszystko poprawne: 16 z 16, załączniki opcjonalne', () => {
    const readiness = getRegistrationReadiness(new Set(), {
      requiresJustification: false,
      attachmentsCount: 0,
    })
    expect(readiness.done).toBe(16)
    expect(readiness.total).toBe(16)
    expect(readiness.sections.map((section) => [section.label, section.complete])).toEqual([
      ['Informacje o dokumencie', true],
      ['Dane finansowe', true],
      ['Kontrahenci', true],
      ['Załączniki (opcjonalnie)', false],
    ])
  })

  it('przekroczenie budżetu dolicza uzasadnienie (17 pól)', () => {
    const readiness = getRegistrationReadiness(new Set(['overrunJustification', 'seller']), {
      requiresJustification: true,
      attachmentsCount: 2,
    })
    expect(readiness).toMatchObject({ done: 15, total: 17 })
    expect(readiness.sections.map((section) => section.complete)).toEqual([
      true,
      false,
      false,
      true,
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
      { name: 'Adam Łoś', department: 'Zarząd' },
      { name: 'Żaneta Nowak', department: 'IT' },
    ])
    expect(
      getContractorDirectory([
        { name: 'Nexora Sp. z o.o.', nip: '5213456789' },
        { name: 'Fluxis Sp. z o.o.', nip: '5831002030' },
        { name: 'Nexora Sp. z o.o.', nip: '5213456789' },
      ]).map((entry) => entry.name),
    ).toEqual(['Fluxis Sp. z o.o.', 'Nexora Sp. z o.o.'])
  })
})

describe('buildNewDocument', () => {
  const ctx = {
    id: 'doc-00185',
    now: new Date(2026, 10, 7, 9, 30, 0),
    actor: { name: 'Jan Kowalski', department: 'Administracja' },
    recipient: { name: 'Michał Zawadzki', department: 'Dział IT' },
    seller: { name: 'Nexora Sp. z o.o.', nip: '5213456789' },
    buyer: { name: 'Fluxis Sp. z o.o.', nip: '5831002030' },
    budget: FORM_BUDGETS[0]!,
    attachments: [
      {
        id: 'att-1',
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
      contractor: { name: 'Nexora Sp. z o.o.', nip: '5213456789' },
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
