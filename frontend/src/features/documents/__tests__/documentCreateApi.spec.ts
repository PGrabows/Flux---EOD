import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createDocument, fetchDocumentFormDictionaries } from '../api/documentCreate'
import type { DocumentFormValues } from '../documentFormSchema'
import { fetchDocumentDetails } from '../api/documentDetails'
import { loadMockDocuments } from '../mocks/documentQueries'
import { DocumentActionError } from '../errors'
import { nextMockDocumentId, resetDocumentMockStore } from '../mocks/documentStore'
import { FLUXIS, FORM_BUDGETS, validFormValues } from './documentFormFixtures'

beforeEach(() => {
  vi.stubEnv('VITE_DEMO_MODE', 'true')
})

afterEach(() => {
  vi.useRealTimers()
  resetDocumentMockStore()
})

describe('słowniki formularza', () => {
  it('odbiorcy i kontrahenci (z nabywcą Fluxis) z danych demo', async () => {
    const dictionaries = await fetchDocumentFormDictionaries()
    expect(dictionaries.recipients).toContainEqual({
      id: 'Michał Zawadzki',
      name: 'Michał Zawadzki',
      department: 'Dział IT',
    })
    expect(dictionaries.contractors).toContainEqual(FLUXIS)
    expect(new Set(dictionaries.contractors.map((entry) => entry.name)).size).toBe(
      dictionaries.contractors.length,
    )
  })
})

describe('createDocument', () => {
  const create = (changes: Partial<DocumentFormValues> = {}) =>
    createDocument({
      values: { ...validFormValues(), ...changes },
      contractors: [],
      attachments: [],
      budget: FORM_BUDGETS[0]!,
    })

  it('zapisuje dokument w magazynie demo z kolejnym numerem', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 7, 9, 30) })
    expect(nextMockDocumentId()).toBe('doc-00185')

    const created = await create()

    expect(created).toMatchObject({
      id: 'doc-00185',
      number: 'DOC-2026-00185',
      registeredAt: '2026-11-07',
      status: 'in-approval',
    })
    expect(loadMockDocuments()[0]?.id).toBe('doc-00185')
    expect(await fetchDocumentDetails('doc-00185')).toEqual(created)
    expect(nextMockDocumentId()).toBe('doc-00186')
    expect((await create()).number).toBe('DOC-2026-00186')

    vi.setSystemTime(new Date(2027, 0, 2))
    expect((await create()).number).toBe('DOC-2027-00001')
  })

  it('niepoprawne dane → błąd walidacji, bez zapisu', async () => {
    await expect(create({ archiveNumber: '' })).rejects.toEqual(
      new DocumentActionError('validation', 'Podaj numer archiwalny'),
    )
    expect(loadMockDocuments()).toHaveLength(26)
  })
})
