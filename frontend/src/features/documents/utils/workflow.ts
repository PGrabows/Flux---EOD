import { format } from 'date-fns'

import { DocumentActionError } from '../errors'
import type { DocumentDetails, DocumentHistoryEntry, WorkflowStep } from '../types'

/*
 * Czyste funkcje obiegu dokumentu (mock). Zwracają nowe obiekty – wejście nie jest mutowane.
 *
 * TODO(Faza 3): przejścia obiegu wykonuje serwer (łańcuch akceptacji, uprawnienia, audit log);
 * klient tylko wyświetla wynik. Te funkcje zostaną wtedy usunięte razem z mockiem.
 */

export interface WorkflowProgress {
  /** Numer bieżącego etapu (1…total). */
  position: number
  total: number
  /** Np. „Etap 4 z 6”. */
  label: string
}

/** Bieżący etap = pierwszy niezakończony; gdy wszystkie są zakończone – ostatni. */
export function getWorkflowProgress(steps: readonly WorkflowStep[]): WorkflowProgress {
  const total = steps.length
  const index = steps.findIndex((step) => step.state !== 'completed')
  const position = index === -1 ? total : index + 1
  return { position, total, label: `Etap ${position} z ${total}` }
}

/** Etap aktualnie w toku albo `undefined`. */
export function getCurrentStep(steps: readonly WorkflowStep[]): WorkflowStep | undefined {
  return steps.find((step) => step.state === 'current')
}

/** Czy dokument czeka na decyzję (akceptacja/odrzucenie) na etapie akceptacji. */
export function canDecide(document: Pick<DocumentDetails, 'status' | 'workflow'>): boolean {
  return document.status === 'in-approval' && getCurrentStep(document.workflow)?.kind === 'approval'
}

/** Data i czas lokalny bez strefy – w tym samym formacie co dane dokumentów. */
export function toLocalIsoDateTime(date: Date): string {
  return format(date, "yyyy-MM-dd'T'HH:mm:ss")
}

/** Identyfikator unikalny w obrębie listy, np. `hist-6`. */
function nextId(prefix: string, items: readonly { id: string }[]): string {
  const ids = new Set(items.map((item) => item.id))
  let counter = items.length + 1
  while (ids.has(`${prefix}-${counter}`)) counter += 1
  return `${prefix}-${counter}`
}

/** Nowe wpisy historii (w kolejności od najnowszego) dopisane na górę listy. */
function prependHistory(
  history: readonly DocumentHistoryEntry[],
  entries: readonly Omit<DocumentHistoryEntry, 'id'>[],
): DocumentHistoryEntry[] {
  const result = [...history]
  // Od najstarszego nowego wpisu, by każdy kolejny trafił nad poprzedni.
  for (const entry of [...entries].reverse()) {
    result.unshift({ ...entry, id: nextId('hist', result) })
  }
  return result
}

function requireDecision(document: DocumentDetails): number {
  if (!canDecide(document)) throw new DocumentActionError('invalid-state')
  return document.workflow.findIndex((step) => step.state === 'current')
}

/**
 * Akceptacja bieżącego etapu: etap → zakończony, kolejny → w toku. Po ostatniej akceptacji
 * dokument ma status „Zaakceptowany”, a w toku jest etap realizacji.
 */
export function applyApproval(
  document: DocumentDetails,
  actor: string,
  now: Date,
): DocumentDetails {
  const index = requireDecision(document)
  const at = toLocalIsoDateTime(now)
  const step = document.workflow[index]!
  const next = document.workflow[index + 1]

  const workflow = document.workflow.map((item, itemIndex): WorkflowStep => {
    if (itemIndex === index) return { ...item, state: 'completed', completedAt: at }
    if (itemIndex === index + 1) return { ...item, state: 'current', startedAt: at }
    return item
  })

  const entries: Omit<DocumentHistoryEntry, 'id'>[] = []
  if (next) {
    entries.push({ at, actor, text: `Przekazano do etapu „${next.name}”`, note: null })
  }
  entries.push({ at, actor, text: `Zaakceptowano – ${step.name}`, note: null })

  return {
    ...document,
    status: next?.kind === 'approval' ? 'in-approval' : 'approved',
    modifiedAt: at,
    workflow,
    history: prependHistory(document.history, entries),
  }
}

/** Odrzucenie na bieżącym etapie; kolejne etapy zostają oczekujące. */
export function applyRejection(
  document: DocumentDetails,
  actor: string,
  reason: string,
  now: Date,
): DocumentDetails {
  const index = requireDecision(document)
  const at = toLocalIsoDateTime(now)
  const step = document.workflow[index]!

  return {
    ...document,
    status: 'rejected',
    modifiedAt: at,
    workflow: document.workflow.map((item, itemIndex): WorkflowStep =>
      itemIndex === index ? { ...item, state: 'rejected', completedAt: at } : item,
    ),
    history: prependHistory(document.history, [
      { at, actor, text: `Odrzucono – ${step.name}`, note: reason },
    ]),
  }
}

/** Komentarz na końcu listy (chronologicznie) + wpis „Dodano komentarz” w historii. */
export function appendComment(
  document: DocumentDetails,
  actor: string,
  body: string,
  now: Date,
): DocumentDetails {
  const at = toLocalIsoDateTime(now)
  return {
    ...document,
    modifiedAt: at,
    comments: [
      ...document.comments,
      { id: nextId('com', document.comments), author: actor, createdAt: at, body },
    ],
    history: prependHistory(document.history, [
      { at, actor, text: 'Dodano komentarz', note: null },
    ]),
  }
}
