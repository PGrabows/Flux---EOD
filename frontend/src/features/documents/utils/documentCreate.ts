import { DOCUMENT_TYPE_LABELS } from '../constants'
import {
  DOCUMENT_FORM_STEPS,
  type DocumentFormStepId,
  type DocumentFormValues,
} from '../documentFormSchema'
import type {
  AttachmentMimeType,
  BudgetOption,
  Currency,
  DocumentDetails,
  DocumentListItem,
  DocumentParty,
  DocumentSubtype,
  DocumentType,
} from '../types'
import {
  calculateGross,
  calculatePoRemaining,
  getBudgetCheck,
  parseFormAmount,
  roundMoney,
} from './amount'
import { toLocalIsoDateTime } from './workflow'

/*
 * Czyste funkcje formularza „Dodaj dokument” (gotowość, słowniki, budowa rekordu demo);
 * wyliczenia kwot – `./amount`.
 * TODO(Faza 3): kwoty pochodne, obieg i wpis historii wylicza serwer – klient tylko podgląda.
 */

const READINESS_LABELS: Record<DocumentFormStepId, string> = {
  info: 'Informacje o dokumencie',
  finance: 'Dane finansowe',
  parties: 'Kontrahenci',
  attachments: 'Załączniki (opcjonalnie)',
}

export interface ReadinessSection {
  id: DocumentFormStepId
  label: string
  complete: boolean
}

export interface RegistrationReadiness {
  /** Poprawnie uzupełnione pola wymagane. */
  done: number
  /** 16 pól wymaganych, 17 – gdy przekroczenie budżetu wymaga uzasadnienia. */
  total: number
  sections: ReadinessSection[]
}

/**
 * Gotowość do rejestracji na podstawie pól z błędami walidacji. Załączniki są opcjonalne –
 * nie wchodzą do licznika, a sekcja jest „uzupełniona”, gdy dodano co najmniej jeden plik.
 */
export function getRegistrationReadiness(
  invalidFields: ReadonlySet<string>,
  {
    requiresJustification,
    attachmentsCount,
  }: { requiresJustification: boolean; attachmentsCount: number },
): RegistrationReadiness {
  let done = 0
  let total = 0
  const sections = DOCUMENT_FORM_STEPS.map((step) => {
    const fields = step.fields.filter(
      (field) => field !== 'overrunJustification' || requiresJustification,
    )
    const valid = fields.filter((field) => !invalidFields.has(field)).length
    done += valid
    total += fields.length
    const complete = step.id === 'attachments' ? attachmentsCount > 0 : valid === fields.length
    return { id: step.id, label: READINESS_LABELS[step.id], complete }
  })
  return { done, total, sections }
}

export interface RecipientEntry {
  name: string
  department: string | null
}

export interface ContractorEntry {
  name: string
  nip: string
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'pl')

/** Odbiorcy w firmie z dokumentów (pierwsze wystąpienie nazwy), alfabetycznie. */
export function getRecipientDirectory(
  documents: readonly Pick<DocumentListItem, 'recipient'>[],
): RecipientEntry[] {
  const entries = new Map<string, RecipientEntry>()
  for (const { recipient } of documents) {
    if (recipient && !entries.has(recipient.name)) entries.set(recipient.name, { ...recipient })
  }
  return [...entries.values()].sort(byName)
}

/** Słownik kontrahentów (unikalne nazwy), alfabetycznie. */
export function getContractorDirectory(
  parties: readonly Pick<DocumentParty, 'name' | 'nip'>[],
): ContractorEntry[] {
  const entries = new Map<string, ContractorEntry>()
  for (const { name, nip } of parties) {
    if (nip !== null && !entries.has(name)) entries.set(name, { name, nip })
  }
  return [...entries.values()].sort(byName)
}

/** Metadane załącznika wybranego w formularzu (treść pliku wysyła dopiero API – Faza 3). */
export interface AttachmentDraft {
  id: string
  fileName: string
  mimeType: AttachmentMimeType
  sizeBytes: number
}

export interface NewDocumentContext {
  id: string
  now: Date
  actor: RecipientEntry
  recipient: RecipientEntry
  seller: ContractorEntry
  buyer: ContractorEntry
  budget: BudgetOption
  attachments: readonly AttachmentDraft[]
}

/**
 * Rekord nowego dokumentu z poprawnych wartości formularza (Z1: tytuł „{Rodzaj} {numer}”,
 * Z2: status „W akceptacji”, uzasadnienie przekroczenia trafia do notatki wpisu historii).
 * Wynik przechodzi `documentDetailsSchema` – sprawdza to warstwa API przed zapisem.
 */
export function buildNewDocument(
  values: DocumentFormValues,
  ctx: NewDocumentContext,
): DocumentDetails {
  const at = toLocalIsoDateTime(ctx.now)
  const type = values.type as DocumentType
  const currency = values.currency as Currency
  const net = parseFormAmount(values.netAmount) ?? 0
  const vatRate = Number(values.vatRate)
  const gross = calculateGross(net, vatRate) ?? 0
  const poAmount = parseFormAmount(values.poAmount) ?? 0
  const check = getBudgetCheck(gross, ctx.budget, currency)
  const justification = values.overrunJustification.trim()
  const exceeded = check?.exceeded === true

  return {
    id: ctx.id,
    title: `${DOCUMENT_TYPE_LABELS[type]} ${values.number.trim()}`,
    number: values.number.trim(),
    type,
    subtype: values.subtype as DocumentSubtype,
    author: { ...ctx.actor },
    modifiedAt: at,
    registeredAt: values.registeredAt,
    status: 'in-approval',
    recipient: { ...ctx.recipient },
    contractor: { ...ctx.seller },
    value: { amount: gross, currency },
    registeredDateTime: `${values.registeredAt}${at.slice(10)}`,
    description: values.description.trim(),
    archiveNumber: values.archiveNumber.trim(),
    parties: [
      { ...ctx.seller, role: 'seller' },
      { ...ctx.buyer, role: 'buyer' },
    ],
    finance: {
      netAmount: net,
      vatRate,
      vatAmount: roundMoney(gross - net),
      grossAmount: gross,
      currency,
      paymentDueDate: values.paymentDueDate,
      purchaseOrder: {
        code: values.poCode.trim(),
        amount: poAmount,
        remaining: calculatePoRemaining(poAmount, gross) ?? 0,
      },
      budget: {
        code: ctx.budget.code,
        name: ctx.budget.name,
        remainingAfterPosting: check?.after ?? ctx.budget.remaining,
      },
    },
    workflow: [
      {
        id: 'step-1',
        name: 'Rejestracja',
        kind: 'registration',
        assignee: ctx.actor.name,
        state: 'completed',
        startedAt: at,
        completedAt: at,
      },
      {
        id: 'step-2',
        name: 'Akceptacja odbiorcy',
        kind: 'approval',
        assignee: ctx.recipient.name,
        state: 'current',
        startedAt: at,
        completedAt: null,
      },
      {
        id: 'step-3',
        name: 'Realizacja',
        kind: 'execution',
        assignee: ctx.recipient.department ?? ctx.recipient.name,
        state: 'pending',
        startedAt: null,
        completedAt: null,
      },
    ],
    attachments: ctx.attachments.map((attachment) => ({
      ...attachment,
      uploadedBy: ctx.actor.name,
      uploadedAt: at,
    })),
    comments: [],
    history: [
      {
        id: 'hist-1',
        at,
        actor: ctx.actor.name,
        text: exceeded
          ? 'Zarejestrowano dokument z przekroczeniem budżetu'
          : 'Zarejestrowano dokument',
        note: exceeded && justification ? justification : null,
      },
    ],
  }
}
