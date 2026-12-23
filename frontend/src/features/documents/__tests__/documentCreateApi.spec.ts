import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createDocument, fetchDocumentFormDictionaries } from '../api/documentCreate'
import { fetchDocumentDetails } from '../api/documentDetails'
import { loadMockDocuments } from '../mocks/documentQueries'
import { DocumentActionError } from '../errors'
import { nextMockDocumentId, resetDocumentMockStore } from '../mocks/documentStore'
import { FORM_BUDGETS, validFormValues } from './documentFormFixtures'

beforeEach(() => {
  vi.stubEnv('VITE_DEMO_MODE', 'true')
})

afterEach(() => {
  resetDocumentMockStore()
})

describe('słowniki formularza', () => {
  it('odbiorcy, kontrahenci (z nabywcą Fluxis) i zajęte numery z danych demo', async () => {
    const dictionaries = await fetchDocumentFormDictionaries()
    expect(dictionaries.recipients).toContainEqual({
      name: 'Michał Zawadzki',
      department: 'Dział IT',
    })
    expect(dictionaries.contractors).toContainEqual({
      name: 'Fluxis Sp. z o.o.',
      nip: '5831002030',
    })
    expect(new Set(dictionaries.contractors.map((entry) => entry.name)).size).toBe(
      dictionaries.contractors.length,
    )
    expect(dictionaries.takenNumbers).toContain('DOC-2026-00183')
  })
})

describe('createDocument', () => {
  it('zapisuje dokument w magazynie demo – widoczny na liście i w szczegółach', async () => {
    expect(nextMockDocumentId()).toBe('doc-00185')

    const created = await createDocument({
      values: validFormValues(),
      attachments: [],
      budget: FORM_BUDGETS[0]!,
    })

    expect(created.id).toBe('doc-00185')
    expect(created.status).toBe('in-approval')
    expect(loadMockDocuments()[0]?.id).toBe('doc-00185')
    expect(await fetchDocumentDetails('doc-00185')).toEqual(created)
    expect(nextMockDocumentId()).toBe('doc-00186')
    expect((await fetchDocumentFormDictionaries()).takenNumbers).toContain('DOC-2026-00190')
  })

  it('zajęty numer i niepoprawne dane → błąd walidacji, bez zapisu', async () => {
    const attempt = (number: string) =>
      createDocument({
        values: { ...validFormValues(), number },
        attachments: [],
        budget: FORM_BUDGETS[0]!,
      })

    await expect(attempt('DOC-2026-00183')).rejects.toEqual(
      new DocumentActionError('validation', 'Dokument o tym numerze już istnieje'),
    )
    await expect(attempt('zły')).rejects.toBeInstanceOf(DocumentActionError)
    expect(loadMockDocuments()).toHaveLength(26)
  })
})
