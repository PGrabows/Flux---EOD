import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import rawBudgets from '@/features/budgets/mocks/budgets.json'

import {
  addDocumentComment,
  approveDocument,
  documentDetailsQueryKey,
  fetchDocumentDetails,
  STALE_STEP_MESSAGE,
  normalizeDocumentId,
  rejectDocument,
} from '../api/documentDetails'
import { loadMockDocuments } from '../mocks/documentQueries'
import { DocumentActionError } from '../errors'
import rawDetails from '../mocks/document-details.json'
import rawDocuments from '../mocks/documents.json'
import { DEMO_ACTOR_NAME, resetDocumentMockStore } from '../mocks/documentStore'
import { documentDetailsSchema } from '../schemas'
import type { DocumentDetails } from '../types'

beforeEach(() => {
  vi.stubEnv('VITE_DEMO_MODE', 'true')
})

afterEach(() => {
  resetDocumentMockStore()
})

async function loadAll(): Promise<DocumentDetails[]> {
  const documents = loadMockDocuments()
  const details = await Promise.all(documents.map((document) => fetchDocumentDetails(document.id)))
  return details.map((item) => {
    expect(item).not.toBeNull()
    return item!
  })
}

async function load(id: string): Promise<DocumentDetails> {
  const details = await fetchDocumentDetails(id)
  expect(details).not.toBeNull()
  return details!
}

function validDetails(): Record<string, unknown> {
  const item = rawDocuments.find((document) => document.id === 'doc-00183')!
  const extra = rawDetails.find((record) => record.id === 'doc-00183')!
  return structuredClone({ ...item, ...extra }) as Record<string, unknown>
}

describe('dane demo szczegółów dokumentów', () => {
  it('każdy dokument z listy ma szczegóły (1:1) i przechodzi walidację schematu', async () => {
    const documents = loadMockDocuments()
    expect(rawDetails).toHaveLength(documents.length)
    expect(new Set(rawDetails.map((record) => record.id))).toEqual(
      new Set(documents.map((document) => document.id)),
    )

    const details = await loadAll()
    expect(details).toHaveLength(26)
  })

  it('data modyfikacji = najnowszy wpis historii, a historia jest od najnowszego', async () => {
    for (const details of await loadAll()) {
      expect(details.history.length, details.id).toBeGreaterThan(0)
      const times = details.history.map((entry) => entry.at)
      expect(times, details.id).toEqual([...times].sort().reverse())
      expect(times[0], details.id).toBe(details.modifiedAt)
    }
  })

  it('wartość bez danych finansowych i komplet pustych list w części dokumentów', async () => {
    const all = await loadAll()
    expect(all.some((details) => details.finance === null)).toBe(true)
    expect(all.some((details) => details.attachments.length === 0)).toBe(true)
    expect(all.some((details) => details.comments.length === 0)).toBe(true)
    expect(all.some((details) => details.parties.length === 0)).toBe(true)
    expect(all.some((details) => (details.finance?.budget?.remainingAfterPosting ?? 0) < 0)).toBe(
      true,
    )
  })

  it('budżety i zamówienia PO zgadzają się z danymi budżetów', async () => {
    const linked = (await loadAll()).filter((details) => details.finance?.budget)
    expect(linked.length).toBeGreaterThan(0)

    for (const details of linked) {
      const { budget, purchaseOrder, currency } = details.finance!
      const source = rawBudgets.budgets.find((item) => item.code === budget!.code)
      expect(source, details.id).toBeDefined()
      expect(budget!.name).toBe(source!.name)
      expect(currency).toBe('PLN')
      expect(budget!.remainingAfterPosting).toBeCloseTo(
        source!.limit - source!.spent - source!.committed,
        2,
      )
      if (purchaseOrder) {
        expect(source!.purchaseOrders, details.id).toContainEqual(purchaseOrder)
      }
    }
  })

  it('doc-00183 odpowiada projektowi z Figmy', async () => {
    const details = await load('doc-00183')

    expect(details).toMatchObject({
      title: 'Faktura FV/10/2026/0457',
      number: 'DOC-2026-00183',
      type: 'invoice',
      subtype: 'cost',
      status: 'in-approval',
      registeredAt: '2026-10-27',
      registeredDateTime: '2026-10-27T09:15:00',
      modifiedAt: '2026-10-28T08:52:00',
      archiveNumber: 'ARCH/2026/FK/00457',
      recipient: { name: 'Michał Zawadzki', department: 'Dział IT' },
      contractor: { name: 'Nexora Sp. z o.o.', nip: '5213456789' },
      value: { amount: 22693.5, currency: 'PLN' },
    })
    expect(details.parties.map(({ name, role }) => [name, role])).toEqual([
      ['Nexora Sp. z o.o.', 'seller'],
      ['Fluxis Sp. z o.o.', 'buyer'],
    ])
    expect(details.finance).toEqual({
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
    expect(details.workflow.map((step) => [step.name, step.assignee, step.state])).toEqual([
      ['Rejestracja', 'Piotr Nowak', 'completed'],
      ['Opisanie', 'Michał Zawadzki', 'completed'],
      ['Akceptacja HoD', 'Anna Kowalska', 'completed'],
      ['Akceptacja dyrektora', 'Marta Wiśniewska', 'current'],
      ['Akceptacja księgowości', 'Dział księgowości', 'pending'],
      ['Realizacja', 'Dział IT', 'pending'],
    ])
    expect(details.attachments.map((item) => [item.fileName, item.sizeBytes / 1024])).toEqual([
      ['FV_10_2026_0457.pdf', 248],
      ['Zamowienie_PO-2026-0312.pdf', 132],
      ['Protokol_odbioru.pdf', 96],
    ])
    expect(details.comments.map((item) => item.author)).toEqual(['Marta Wiśniewska', 'Piotr Nowak'])
    expect(details.history.map((entry) => entry.text)).toEqual([
      'Przekazano do akceptacji dyrektora',
      'Zaakceptowano (HoD)',
      'Dodano załącznik Protokol_odbioru.pdf',
      'Zmieniono opis dokumentu',
      'Zarejestrowano dokument',
    ])
  })
})

describe('fetchDocumentDetails', () => {
  it.each(['doc-99999', '', '../etc/passwd', 'doc-183', 'DOC-2026-00183', 'doc-00183/x'])(
    'zwraca null dla „%s”',
    async (id) => {
      expect(await fetchDocumentDetails(id)).toBeNull()
    },
  )

  it('normalizuje id (wielkość liter i spacje)', async () => {
    expect(normalizeDocumentId('  DOC-00183 ')).toBe('doc-00183')
    expect((await fetchDocumentDetails(' DOC-00183 '))?.id).toBe('doc-00183')
    expect(documentDetailsQueryKey('doc-00183')).toEqual(['documents', 'details', 'doc-00183'])
  })
})

describe('documentDetailsSchema', () => {
  const parse = (mutate: (value: Record<string, unknown>) => void) => {
    const value = validDetails()
    mutate(value)
    return documentDetailsSchema.safeParse(value).success
  }
  const obj = (value: Record<string, unknown>, key: string) => value[key] as Record<string, unknown>
  const list = (value: Record<string, unknown>, key: string) =>
    value[key] as Record<string, unknown>[]

  it('akceptuje poprawne dane', () => {
    expect(parse(() => {})).toBe(true)
  })

  it('odrzuca niespójne dane', () => {
    expect(parse((v) => (v.subtype = 'lease'))).toBe(false)
    expect(parse((v) => (v.registeredDateTime = '2026-10-26T09:15:00'))).toBe(false)
    expect(parse((v) => (v.finance = null))).toBe(false)
    expect(parse((v) => (obj(v, 'finance').grossAmount = 1))).toBe(false)
    expect(parse((v) => (obj(v, 'finance').currency = 'EUR'))).toBe(false)
    expect(parse((v) => (obj(v, 'finance').vatAmount = 4000))).toBe(false)
    expect(parse((v) => (v.status = 'approved'))).toBe(false)
    expect(parse((v) => (v.status = 'draft'))).toBe(false)
    expect(parse((v) => (v.status = 'completed'))).toBe(false)
    expect(parse((v) => (v.status = 'rejected'))).toBe(false)
  })

  it('odrzuca złą kolejność etapów, brak dat i zdublowane id', () => {
    expect(
      parse((v) => {
        const steps = list(v, 'workflow')
        steps[5] = {
          ...steps[5],
          state: 'completed',
          startedAt: '2026-10-28T08:52:00',
          completedAt: '2026-10-28T09:00:00',
        }
      }),
    ).toBe(false)
    expect(
      parse((v) => {
        const steps = list(v, 'workflow')
        steps[3] = { ...steps[3], startedAt: null }
      }),
    ).toBe(false)
    expect(
      parse((v) => {
        const comments = list(v, 'comments')
        comments[1] = { ...comments[1], id: comments[0]!.id }
      }),
    ).toBe(false)
  })

  it('odrzuca niebezpieczne nazwy i zbyt duże załączniki', () => {
    const withAttachment = (patch: Record<string, unknown>) =>
      parse((v) => {
        const attachments = list(v, 'attachments')
        attachments[0] = { ...attachments[0], ...patch }
      })

    expect(withAttachment({ fileName: '../../etc/passwd' })).toBe(false)
    expect(withAttachment({ fileName: 'C:\\plik.pdf' })).toBe(false)
    expect(withAttachment({ fileName: 'plik\0.pdf' })).toBe(false)
    expect(withAttachment({ fileName: 'a'.repeat(256) })).toBe(false)
    expect(withAttachment({ mimeType: 'text/html' })).toBe(false)
    expect(withAttachment({ sizeBytes: 16 * 1024 * 1024 + 1 })).toBe(false)
    expect(withAttachment({ sizeBytes: 16 * 1024 * 1024 })).toBe(true)
  })
})

describe('akcje na dokumencie (mock)', () => {
  it('akceptacja przesuwa obieg i jest widoczna w liście dokumentów', async () => {
    const result = await approveDocument({ id: 'doc-00183', stepId: 'step-4' })

    expect(result.workflow[3]!.state).toBe('completed')
    expect(result.workflow[4]!.state).toBe('current')
    expect(result.history[0]!.actor).toBe(DEMO_ACTOR_NAME)

    const reloaded = await load('doc-00183')
    expect(reloaded.workflow[4]!.state).toBe('current')
    const listed = loadMockDocuments().find((document) => document.id === 'doc-00183')
    expect(listed!.modifiedAt).toBe(result.modifiedAt)
  })

  it('decyzja dotyczy etapu widzianego w UI – powtórzenie zwraca konflikt', async () => {
    await approveDocument({ id: 'doc-00183', stepId: 'step-4' })
    // Drugie kliknięcie z tym samym (już nieaktualnym) etapem – bez zatwierdzenia kolejnego.
    await expect(approveDocument({ id: 'doc-00183', stepId: 'step-4' })).rejects.toMatchObject({
      code: 'invalid-state',
      message: STALE_STEP_MESSAGE,
    })
    await expect(
      rejectDocument({ id: 'doc-00183', stepId: 'step-4', reason: 'Powód' }),
    ).rejects.toMatchObject({ code: 'invalid-state' })

    const details = await load('doc-00183')
    expect(details.workflow.map((step) => step.state)).toEqual([
      'completed',
      'completed',
      'completed',
      'completed',
      'current',
      'pending',
    ])
  })

  it('reset magazynu przywraca dane początkowe', async () => {
    await approveDocument({ id: 'doc-00183', stepId: 'step-4' })
    resetDocumentMockStore()
    expect((await load('doc-00183')).workflow[3]!.state).toBe('current')
  })

  it('odrzucenie wymaga powodu i ustawia status „rejected”', async () => {
    await expect(
      rejectDocument({ id: 'doc-00183', stepId: 'step-4', reason: '   ' }),
    ).rejects.toMatchObject({
      code: 'validation',
      message: 'Podaj powód odrzucenia',
    })

    const result = await rejectDocument({
      id: 'doc-00183',
      stepId: 'step-4',
      reason: '  Zła kwota  ',
    })
    expect(result.status).toBe('rejected')
    expect(result.history[0]).toMatchObject({
      text: 'Odrzucono – Akceptacja dyrektora',
      note: 'Zła kwota',
    })

    // Po odrzuceniu decyzja nie jest już możliwa.
    await expect(approveDocument({ id: 'doc-00183', stepId: 'step-4' })).rejects.toMatchObject({
      code: 'invalid-state',
    })
  })

  it('komentarz jest walidowany i zapisywany', async () => {
    await expect(addDocumentComment({ id: 'doc-00183', body: '' })).rejects.toBeInstanceOf(
      DocumentActionError,
    )
    await expect(
      addDocumentComment({ id: 'doc-00183', body: 'x'.repeat(2001) }),
    ).rejects.toMatchObject({ code: 'validation' })

    const result = await addDocumentComment({ id: 'doc-00183', body: ' Nowy komentarz ' })
    expect(result.comments.at(-1)).toMatchObject({
      author: DEMO_ACTOR_NAME,
      body: 'Nowy komentarz',
    })
    expect(result.history[0]!.text).toBe('Dodano komentarz')
  })

  it('akcja na nieistniejącym dokumencie zwraca błąd not-found', async () => {
    await expect(approveDocument({ id: 'doc-99999', stepId: 'step-1' })).rejects.toMatchObject({
      code: 'not-found',
    })
    await expect(addDocumentComment({ id: '../etc', body: 'Treść' })).rejects.toMatchObject({
      code: 'not-found',
    })
  })

  it('dokument w wersji roboczej nie może być zaakceptowany', async () => {
    await expect(approveDocument({ id: 'doc-00179', stepId: 'step-2' })).rejects.toMatchObject({
      code: 'invalid-state',
    })
  })
})
