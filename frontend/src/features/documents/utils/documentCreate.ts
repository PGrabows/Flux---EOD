import { DOCUMENT_TYPE_LABELS } from '../constants'
import {
  DOCUMENT_FORM_STEPS,
  type DocumentFormFieldName,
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
import { type ContractorEntry, toContractorEntry } from './contractors'
import { getPartyRoles } from './documentForm'
import { toLocalIsoDateTime } from './workflow'

/*
 * Gotowość formularza rejestracji oraz budowa słowników i rekordu w wersji demo (poza nią numer,
 * kwoty pochodne, status i historię ustala serwer). Wyliczenia kwot – `./amount`.
 */

const READINESS_LABELS: Record<DocumentFormStepId, string> = {
  info: 'Informacje o dokumencie',
  finance: 'Dane finansowe',
  parties: 'Kontrahenci',
  attachments: 'Załączniki',
}

/** Pola z wartością początkową – same nie świadczą o uzupełnieniu sekcji. */
const PRESET_FIELDS: ReadonlySet<DocumentFormFieldName> = new Set(['vatRate', 'currency'])

export interface ReadinessSection {
  id: DocumentFormStepId
  label: string
  complete: boolean
}

export interface RegistrationReadiness {
  /** Poprawnie uzupełnione pola wymagane. */
  done: number
  total: number
  sections: ReadinessSection[]
}

/**
 * Gotowość do rejestracji. Licznik obejmuje pola wymagane przy bieżących wartościach; sekcja
 * bez pól wymaganych jest „uzupełniona”, gdy coś w niej wpisano (załączniki: dodano plik).
 */
export function getRegistrationReadiness(
  values: Partial<DocumentFormValues>,
  invalidFields: ReadonlySet<string>,
  requiredFields: ReadonlySet<DocumentFormFieldName>,
  attachmentsCount: number,
): RegistrationReadiness {
  let done = 0
  let total = 0
  const sections = DOCUMENT_FORM_STEPS.map(({ id, fields }) => {
    const required = fields.filter((field) => requiredFields.has(field))
    done += required.filter((field) => !invalidFields.has(field)).length
    total += required.length
    const isOptional = required.length === 0
    const hasContent =
      attachmentsCount > 0 && id === 'attachments'
        ? true
        : fields.some((field) => !PRESET_FIELDS.has(field) && Boolean(values[field]?.trim()))
    return {
      id,
      label: isOptional ? `${READINESS_LABELS[id]} (opcjonalnie)` : READINESS_LABELS[id],
      complete: fields.every((field) => !invalidFields.has(field)) && (!isOptional || hasContent),
    }
  })
  return { done, total, sections }
}

export interface RecipientEntry {
  id: string
  name: string
  department: string | null
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'pl')

/** Odbiorcy w firmie z dokumentów (pierwsze wystąpienie nazwy), alfabetycznie. */
export function getRecipientDirectory(
  documents: readonly Pick<DocumentListItem, 'recipient'>[],
): RecipientEntry[] {
  const entries = new Map<string, RecipientEntry>()
  for (const { recipient } of documents) {
    if (recipient && !entries.has(recipient.name)) {
      entries.set(recipient.name, { id: recipient.name, ...recipient })
    }
  }
  return [...entries.values()].sort(byName)
}

/** Słownik kontrahentów (unikalne nazwy), alfabetycznie. */
export function getContractorDirectory(
  parties: readonly Pick<DocumentParty, 'name' | 'nip'>[],
): ContractorEntry[] {
  const entries = new Map<string, ContractorEntry>()
  for (const { name, nip } of parties) {
    if (nip !== null && !entries.has(name)) {
      entries.set(name, toContractorEntry({ id: name, name, nip }))
    }
  }
  return [...entries.values()].sort(byName)
}

/** Plik wybrany w formularzu – wysyłany po zapisaniu danych dokumentu. */
export interface AttachmentDraft {
  id: string
  file: File
  fileName: string
  mimeType: AttachmentMimeType
  sizeBytes: number
}

export interface NewDocumentContext {
  id: string
  number: string
  now: Date
  actor: Omit<RecipientEntry, 'id'>
  recipient: RecipientEntry
  seller: ContractorEntry | undefined
  buyer: ContractorEntry | undefined
  budget: BudgetOption | null
  attachments: readonly AttachmentDraft[]
}

/**
 * Rekord demo nowego dokumentu z poprawnych wartości formularza (Z1: domyślny tytuł „{Rodzaj} {numer}”,
 * Z2: status „W akceptacji”, uzasadnienie przekroczenia trafia do notatki wpisu historii).
 * Wynik przechodzi `documentDetailsSchema` – sprawdza to warstwa API przed zapisem.
 */
export function buildNewDocument(
  values: DocumentFormValues,
  ctx: NewDocumentContext,
): DocumentDetails {
  const at = toLocalIsoDateTime(ctx.now)
  const registeredAt = at.slice(0, 10)
  const type = values.type as DocumentType
  const currency = values.currency as Currency
  const net = parseFormAmount(values.netAmount)
  const vatRate = Number(values.vatRate)
  const gross = calculateGross(net, vatRate)
  const poAmount = parseFormAmount(values.poAmount)
  const check = getBudgetCheck(gross, ctx.budget, currency)
  const justification = values.overrunJustification.trim()
  const exceeded = check?.exceeded === true
  const recipient = { name: ctx.recipient.name, department: ctx.recipient.department }
  const roles = getPartyRoles(values)
  const parties = [ctx.seller, ctx.buyer].flatMap((entry, index) =>
    entry ? [{ name: entry.name, nip: entry.nip, role: roles[index]! }] : [],
  )
  const contractor = ctx.seller ?? ctx.buyer

  return {
    id: ctx.id,
    title: values.title.trim() || `${DOCUMENT_TYPE_LABELS[type]} ${ctx.number}`,
    number: ctx.number,
    type,
    subtype: values.subtype as DocumentSubtype,
    author: { ...ctx.actor },
    modifiedAt: at,
    registeredAt,
    status: 'in-approval',
    recipient,
    contractor: contractor ? { name: contractor.name, nip: contractor.nip } : null,
    value: gross === null ? null : { amount: gross, currency },
    registeredDateTime: at,
    description: values.description.trim(),
    archiveNumber: values.archiveNumber.trim(),
    externalNumber: values.externalNumber.trim() || null,
    documentDate: values.documentDate || null,
    parties,
    finance:
      net === null || gross === null
        ? null
        : {
            netAmount: net,
            vatRate,
            vatAmount: roundMoney(gross - net),
            grossAmount: gross,
            currency,
            paymentDueDate: values.paymentDueDate || null,
            purchaseOrder: values.poCode
              ? {
                  code: values.poCode.trim(),
                  amount: poAmount,
                  remaining: calculatePoRemaining(poAmount, gross),
                }
              : null,
            budget: ctx.budget && {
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
    attachments: ctx.attachments.map(({ id, fileName, mimeType, sizeBytes }) => ({
      id,
      fileName,
      mimeType,
      sizeBytes,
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
