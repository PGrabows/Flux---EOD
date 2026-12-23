import { describe, expect, it } from 'vitest'

import { type EditableDocument, editableDocumentSchema } from '../apiSchemas'
import { findContractor, isValidNip, normalizeNip, toContractorEntry } from '../utils/contractors'
import {
  getChangedPayload,
  getPartyRoles,
  mergeFormValues,
  toDocumentPayload,
  toFormField,
  toFormValues,
} from '../utils/documentForm'
import { apiDetails } from './apiFixtures'
import { FLUXIS, NEXORA, validFormValues } from './documentFormFixtures'

const SELLER = toContractorEntry({ id: 'c1', name: 'Nowa nazwa', nip: null })
const contractors = [NEXORA, FLUXIS, SELLER]

function editable(overrides: Record<string, unknown> = {}): EditableDocument {
  return editableDocumentSchema.parse(
    apiDetails({ recipient: { id: 'u1', name: 'Anna Lis', department: null }, ...overrides }),
  )
}

describe('kontrahenci', () => {
  it('sprawdza cyfrę kontrolną NIP po usunięciu separatorów i przedrostka', () => {
    expect(isValidNip(normalizeNip('PL 526-025-09-95'))).toBe(true)
    expect(isValidNip('5260250994')).toBe(false)
    expect(isValidNip('0000000000')).toBe(false)
  })

  it('rozpoznaje firmę po etykiecie, nazwie i NIP, ale nie po niejednoznacznej nazwie', () => {
    expect(findContractor(contractors, 'nexora sp. z o.o.')).toBe(NEXORA)
    expect(findContractor(contractors, '583-100-20-33')).toBe(FLUXIS)
    expect(findContractor(contractors, 'Nexora')).toBeUndefined()

    const namesake = toContractorEntry({ id: 'x', name: NEXORA.name, nip: '5260250995' })
    expect(findContractor([...contractors, namesake], NEXORA.name)).toBeUndefined()
    expect(findContractor([...contractors, namesake], namesake.label)).toBe(namesake)
  })
})

describe('toDocumentPayload', () => {
  it('zamienia pola tekstowe na treść żądania', () => {
    expect(toDocumentPayload(validFormValues(), contractors)).toEqual({
      type: 'invoice',
      subtype: 'cost',
      title: null,
      description: expect.stringContaining('Faktura za licencje'),
      recipientId: 'Michał Zawadzki',
      archiveNumber: 'ARCH/2026/FK/00457',
      externalNumber: 'FV/10/2026/0457',
      documentDate: '2026-10-28',
      finance: {
        currency: 'PLN',
        netAmount: 18450,
        vatRate: 23,
        paymentDueDate: '2026-11-10',
        poCode: 'PO-2026-0312',
        poAmount: 24000,
        budgetCode: 'FIN-2026-01',
        budgetNote: null,
      },
      parties: [
        { role: 'seller', contractorId: NEXORA.id },
        { role: 'buyer', contractorId: FLUXIS.id },
      ],
    })
  })

  it('bez kwoty netto nie wysyła finansów, a role stron zależą od rodzaju', () => {
    const lease = { ...validFormValues(), type: 'contract', subtype: 'lease', netAmount: '' }
    const payload = toDocumentPayload({ ...lease, buyer: '' }, contractors)
    expect(payload.finance).toBeNull()
    expect(payload.parties).toEqual([{ role: 'lessor', contractorId: NEXORA.id }])
    expect(getPartyRoles({ type: 'contract', subtype: 'nda' })).toEqual(['contractor', 'client'])
  })
})

describe('edycja', () => {
  it('niezmieniony dokument nie daje zmian', () => {
    const document = editable()
    const values = toFormValues(document, contractors)
    // Nazwa z dokumentu to kopia z chwili dodania; w polu jest aktualna pozycja słownika.
    expect(values.seller).toBe('Nowa nazwa')
    const payload = toDocumentPayload(values, contractors, document)
    expect(getChangedPayload(payload, payload)).toEqual({})
    expect(
      getChangedPayload(
        payload,
        toDocumentPayload({ ...values, title: 'Nowy' }, contractors, document),
      ),
    ).toEqual({ title: 'Nowy' })
  })

  it('zachowuje role zapisane w dokumencie, dopóki rodzaj się nie zmieni', () => {
    const document = editable({
      parties: [{ role: 'contractor', contractorId: 'c1', name: 'X', nip: null }],
    })
    const values = toFormValues(document, contractors)
    expect(getPartyRoles(values, document)).toEqual(['contractor', 'buyer'])
    expect(getPartyRoles({ type: 'contract', subtype: 'lease' }, document)).toEqual([
      'lessor',
      'lessee',
    ])
  })

  it('łączy wpis użytkownika z nowszą wersją i wskazuje konflikty', () => {
    const before = validFormValues()
    const current = { ...before, description: 'Mój opis', title: 'Wspólny', poCode: 'PO-2026-0001' }
    const fresh = {
      ...before,
      description: 'Cudzy opis',
      title: 'Wspólny',
      archiveNumber: 'ARCH/NOWY',
    }
    expect(mergeFormValues(before, current, fresh)).toEqual({
      values: { ...current, archiveNumber: 'ARCH/NOWY' },
      conflicts: ['description'],
    })
  })

  it('przypisuje pola z błędu 422 do pól formularza', () => {
    expect(toFormField('recipientId', { seller: 'X' })).toBe('recipient')
    expect(toFormField('finance.budgetNote', { seller: 'X' })).toBe('overrunJustification')
    expect(toFormField('parties.0.contractorId', { seller: 'X' })).toBe('seller')
    expect(toFormField('parties.0.contractorId', { seller: '' })).toBe('buyer')
    expect(toFormField('parties.1.contractorId', { seller: 'X' })).toBe('buyer')
    expect(toFormField('nieznane', { seller: 'X' })).toBeUndefined()
  })
})
