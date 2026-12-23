import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fetchDocumentDetails } from '../api/documentDetails'
import { DocumentActionError } from '../errors'
import { resetDocumentMockStore } from '../mocks/documentStore'
import { documentDetailsSchema } from '../schemas'
import type { DocumentDetails, WorkflowStep } from '../types'
import {
  applyApproval,
  applyRejection,
  appendComment,
  canDecide,
  getWorkflowProgress,
  toLocalIsoDateTime,
} from '../utils/workflow'

const NOW = new Date(2026, 10, 2, 14, 5, 0)
const NOW_ISO = '2026-11-02T14:05:00'

beforeEach(() => {
  vi.stubEnv('VITE_DEMO_MODE', 'true')
})
afterEach(() => resetDocumentMockStore())

async function load(id: string): Promise<DocumentDetails> {
  const details = await fetchDocumentDetails(id)
  if (!details) throw new Error(`Brak ${id}`)
  return details
}

function step(state: WorkflowStep['state']): WorkflowStep {
  return {
    id: state,
    name: state,
    kind: 'approval',
    assignee: 'X',
    state,
    startedAt: null,
    completedAt: null,
  }
}

describe('getWorkflowProgress', () => {
  it('wskazuje pierwszy niezakończony etap', () => {
    expect(
      getWorkflowProgress([step('completed'), step('completed'), step('current'), step('pending')])
        .label,
    ).toBe('Etap 3 z 4')
    expect(getWorkflowProgress([step('completed'), step('rejected'), step('pending')])).toEqual({
      position: 2,
      total: 3,
      label: 'Etap 2 z 3',
    })
  })

  it('po zakończeniu wszystkich etapów pokazuje ostatni', () => {
    expect(getWorkflowProgress([step('completed'), step('completed')]).label).toBe('Etap 2 z 2')
  })
})

describe('toLocalIsoDateTime', () => {
  it('formatuje czas lokalny bez strefy', () => {
    expect(toLocalIsoDateTime(NOW)).toBe(NOW_ISO)
  })
})

describe('canDecide', () => {
  it('tylko dokument w akceptacji na etapie akceptacji', async () => {
    expect(canDecide(await load('doc-00183'))).toBe(true)
    expect(canDecide(await load('doc-00179'))).toBe(false) // wersja robocza
    expect(canDecide(await load('doc-00171'))).toBe(false) // odrzucony
    expect(canDecide(await load('doc-00162'))).toBe(false) // zaakceptowany
  })
})

describe('applyApproval', () => {
  it('kończy bieżący etap, uruchamia kolejny i dopisuje historię na górę', async () => {
    const before = await load('doc-00183')
    const snapshot = structuredClone(before)
    const after = applyApproval(before, 'Jan Kowalski', NOW)

    expect(before).toEqual(snapshot) // bez mutacji wejścia
    expect(after.status).toBe('in-approval')
    expect(after.modifiedAt).toBe(NOW_ISO)
    expect(after.workflow[3]).toMatchObject({ state: 'completed', completedAt: NOW_ISO })
    expect(after.workflow[4]).toMatchObject({ state: 'current', startedAt: NOW_ISO })
    expect(after.history.slice(0, 2)).toMatchObject([
      { text: 'Przekazano do etapu „Akceptacja księgowości”', actor: 'Jan Kowalski', at: NOW_ISO },
      { text: 'Zaakceptowano – Akceptacja dyrektora', actor: 'Jan Kowalski', at: NOW_ISO },
    ])
    expect(new Set(after.history.map((entry) => entry.id)).size).toBe(after.history.length)
    expect(getWorkflowProgress(after.workflow).label).toBe('Etap 5 z 6')
    expect(documentDetailsSchema.safeParse(after).success).toBe(true)
  })

  it('po ostatniej akceptacji dokument jest zaakceptowany, a realizacja w toku', async () => {
    const after = applyApproval(
      applyApproval(await load('doc-00183'), 'Jan Kowalski', NOW),
      'Jan Kowalski',
      NOW,
    )

    expect(after.status).toBe('approved')
    expect(after.workflow.at(-1)).toMatchObject({ name: 'Realizacja', state: 'current' })
    expect(after.history[0]!.text).toBe('Przekazano do etapu „Realizacja”')
    expect(canDecide(after)).toBe(false)
    expect(documentDetailsSchema.safeParse(after).success).toBe(true)
    expect(() => applyApproval(after, 'Jan Kowalski', NOW)).toThrow(DocumentActionError)
  })

  it('odrzuca dokument poza etapem akceptacji', async () => {
    const draft = await load('doc-00179')
    try {
      applyApproval(draft, 'X', NOW)
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(DocumentActionError)
      expect((error as DocumentActionError).code).toBe('invalid-state')
    }
  })
})

describe('applyRejection', () => {
  it('oznacza etap jako odrzucony, kolejne zostają oczekujące', async () => {
    const after = applyRejection(await load('doc-00183'), 'Jan Kowalski', 'Zła kwota', NOW)

    expect(after.status).toBe('rejected')
    expect(after.workflow[3]).toMatchObject({ state: 'rejected', completedAt: NOW_ISO })
    expect(after.workflow.slice(4).map((item) => item.state)).toEqual(['pending', 'pending'])
    expect(after.history[0]).toMatchObject({
      text: 'Odrzucono – Akceptacja dyrektora',
      note: 'Zła kwota',
    })
    expect(documentDetailsSchema.safeParse(after).success).toBe(true)
    expect(() => applyRejection(after, 'Jan Kowalski', 'Ponownie', NOW)).toThrow(
      DocumentActionError,
    )
  })
})

describe('appendComment', () => {
  it('dopisuje komentarz na końcu i wpis historii na górze', async () => {
    const before = await load('doc-00183')
    const after = appendComment(before, 'Jan Kowalski', 'Treść', NOW)

    expect(after.comments).toHaveLength(before.comments.length + 1)
    expect(after.comments.at(-1)).toEqual({
      id: 'com-3',
      author: 'Jan Kowalski',
      createdAt: NOW_ISO,
      body: 'Treść',
    })
    expect(after.history[0]).toMatchObject({ text: 'Dodano komentarz', at: NOW_ISO })
    expect(after.modifiedAt).toBe(NOW_ISO)
    expect(after.status).toBe(before.status)
  })

  it('komentarz można dodać także do dokumentu poza akceptacją', async () => {
    const after = appendComment(await load('doc-00179'), 'Jan Kowalski', 'Uwaga', NOW)
    expect(after.comments.at(-1)!.body).toBe('Uwaga')
  })
})
