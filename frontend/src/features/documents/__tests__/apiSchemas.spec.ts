import { describe, expect, it } from 'vitest'

import { fetchDocumentCount, fetchDocuments, toFilterParams } from '../api/documents'
import {
  apiDocumentDetailsSchema,
  apiDocumentHistorySchema,
  documentPageSchema,
} from '../apiSchemas'
import { createEmptyFilterCriteria } from '../constants'
import { toHistoryEntry } from '../utils/history'
import { apiDetails } from './apiFixtures'
import { mockDocumentsServer, toApiDocument } from './documentsServer'
import { makeDocument, makeDocuments } from './fixtures'

const noFilters = { ...createEmptyFilterCriteria(), query: '' }

describe('zapytania listy', () => {
  it('wysyła wszystkie ustawione kryteria pod nazwami z API', () => {
    const params = toFilterParams({
      query: ' umowa & najem ',
      statuses: ['draft', 'rejected'],
      type: 'invoice',
      subtype: 'vat',
      registeredFrom: '2026-10-01',
      registeredTo: '2026-10-31',
      recipient: { id: 'u-1', name: 'Adam Lis' },
      contractorQuery: ' 521-345 ',
      currency: 'EUR',
      valueMin: 0,
      valueMax: 1500.5,
    })
    expect(params.toString()).toBe(
      'q=umowa+%26+najem&status=draft&status=rejected&type=invoice&subtype=vat' +
        '&registeredFrom=2026-10-01&registeredTo=2026-10-31&recipientId=u-1' +
        '&contractor=521-345&currency=EUR&valueMin=0&valueMax=1500.5',
    )
  })

  it('pomija puste kryteria; waluty bez kwoty nie wysyła, bo zawęziłaby listę', () => {
    expect(toFilterParams({ ...noFilters, query: '  ', currency: 'EUR' }).toString()).toBe('')
  })

  it('strona to limit i offset, a podgląd liczby prosi o sam wynik', async () => {
    const { requests } = mockDocumentsServer({ documents: makeDocuments(7) })

    const page = await fetchDocuments({ filters: noFilters, sortDirection: 'asc', page: 2 })
    expect(page.total).toBe(7)
    expect(page.items).toHaveLength(2)
    expect(await fetchDocumentCount(noFilters)).toBe(7)
    expect(requests).toEqual([
      '/documents?sort=modifiedAt&order=asc&limit=5&offset=5',
      '/documents?limit=0',
    ])
  })
})

describe('odpowiedzi API', () => {
  it('wiersz może nie mieć podtypu, osób, działu, kontrahenta i wartości', () => {
    const row = toApiDocument(makeDocument())
    const parse = (overrides: object) =>
      documentPageSchema.parse({ items: [{ ...row, ...overrides }], total: 1 }).items[0]

    expect(parse({ subtype: null, author: null, recipient: null })).toMatchObject({
      subtype: null,
      author: null,
      recipient: null,
      contractor: null,
      value: null,
    })
    expect(parse({ author: { id: 'u', name: 'Jan', department: null } })?.author).toEqual({
      name: 'Jan',
      department: null,
    })
    expect(parse({ contractor: { name: 'Acme GmbH', nip: null } })?.contractor?.nip).toBeNull()
    expect(() => parse({ status: 'nieznany' })).toThrow()
  })

  it('szczegóły: moment rejestracji, PO, budżet i puste sekcje bez backendu', () => {
    const details = apiDocumentDetailsSchema.parse(apiDetails())

    expect(details).toMatchObject({
      registeredDateTime: '2026-10-27T23:30:00+00:00',
      // Dzień według czasu polskiego – inny niż w UTC.
      registeredAt: '2026-10-28',
      externalNumber: 'FV/10/2026/0457',
      workflow: [],
      comments: [],
      finance: {
        grossAmount: 123.01,
        purchaseOrder: { code: 'PO-2026-0312', amount: 200.02, remaining: 77.01 },
        budget: { code: 'FIN-2026-01', name: null, remainingAfterPosting: null, note: 'Pilne' },
      },
    })
  })

  it('szczegóły bez finansów oraz z PO bez kwoty', () => {
    expect(apiDocumentDetailsSchema.parse(apiDetails({ finance: null })).finance).toBeNull()

    const { finance } = apiDetails()
    const details = apiDocumentDetailsSchema.parse(
      apiDetails({ finance: { ...finance, poAmount: null, budgetCode: null } }),
    )
    expect(details.finance?.purchaseOrder).toEqual({
      code: 'PO-2026-0312',
      amount: null,
      remaining: null,
    })
    expect(details.finance?.budget).toBeNull()
  })

  it.each([
    ['created', null, 'Zarejestrowano dokument'],
    ['updated', { title: ['A', 'B'], poCode: [null, 'x'] }, 'Zmieniono: tytuł, numer PO'],
    ['updated', { nowePole: [1, 2] }, 'Zmieniono: nowePole'],
    ['deleted', null, 'Usunięto dokument'],
    ['attachment.added', { file: [null, 'a.pdf'] }, 'Dodano załącznik a.pdf'],
    [
      'attachment.replaced',
      { file: ['a.pdf', 'b.pdf'] },
      'Zastąpiono załącznik a.pdf plikiem b.pdf',
    ],
    ['attachment.replaced', { file: ['a.pdf', 'a.pdf'] }, 'Dodano nową wersję załącznika a.pdf'],
    ['attachment.deleted', { file: ['a.pdf', null] }, 'Usunięto załącznik a.pdf'],
    ['nieznane', null, 'Zmieniono dokument'],
  ] as const)('historia: %s %o → „%s”', (action, changes, text) => {
    const { items } = apiDocumentHistorySchema.parse({
      items: [
        {
          id: 'e1',
          at: '2026-10-27T09:15:00.123456+00:00',
          actor: 'Jan',
          action,
          changes:
            changes &&
            Object.fromEntries(
              Object.entries(changes).map(([key, [before, after]]) => [
                key,
                { old: before, new: after },
              ]),
            ),
          note: null,
        },
      ],
    })
    expect(toHistoryEntry(items[0]!)).toEqual({
      id: 'e1',
      at: '2026-10-27T09:15:00.123456+00:00',
      actor: 'Jan',
      text,
      note: null,
    })
  })
})
