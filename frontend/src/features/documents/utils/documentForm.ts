import type { EditableDocument } from '../apiSchemas'
import {
  createEmptyDocumentForm,
  type DocumentFormFieldName,
  type DocumentFormValues,
} from '../documentFormSchema'
import type { DocumentPartyRole } from '../types'
import { parseFormAmount } from './amount'
import type { ContractorEntry } from './contractors'
import { formatMoney } from './format'

/*
 * Przekład między dokumentem z API, polami formularza i treścią żądań `POST`/`PATCH /documents`.
 */

/** Role pól „pierwsza strona” i „druga strona”. */
export type PartyRoles = readonly [DocumentPartyRole, DocumentPartyRole]

const FIRST_PARTY_ROLES: readonly DocumentPartyRole[] = ['seller', 'contractor', 'lessor']
const SECOND_PARTY_ROLES: readonly DocumentPartyRole[] = ['buyer', 'client', 'lessee']

type Original = Pick<EditableDocument, 'type' | 'subtype' | 'parties'>

const findParty = (parties: Original['parties'], roles: readonly DocumentPartyRole[]) =>
  parties.find((party) => roles.includes(party.role))

/**
 * Role stron zależnie od rodzaju dokumentu. Edytowany dokument, którego rodzaju nie zmieniono,
 * zachowuje role, z którymi go zapisano.
 */
export function getPartyRoles(
  { type, subtype }: Pick<DocumentFormValues, 'type' | 'subtype'>,
  original?: Original,
): PartyRoles {
  const defaults: PartyRoles =
    type !== 'contract'
      ? ['seller', 'buyer']
      : subtype === 'lease'
        ? ['lessor', 'lessee']
        : ['contractor', 'client']
  if (!original || original.type !== type || (original.subtype ?? '') !== subtype) return defaults
  return [
    findParty(original.parties, FIRST_PARTY_ROLES)?.role ?? defaults[0],
    findParty(original.parties, SECOND_PARTY_ROLES)?.role ?? defaults[1],
  ]
}

export interface DocumentPayload {
  type: string
  subtype: string
  title: string | null
  description: string
  recipientId: string
  archiveNumber: string | null
  externalNumber: string | null
  documentDate: string | null
  finance: {
    currency: string
    netAmount: number
    vatRate: number
    paymentDueDate: string | null
    poCode: string | null
    poAmount: number | null
    budgetCode: string | null
    budgetNote: string | null
  } | null
  parties: { role: DocumentPartyRole; contractorId: string }[]
}

const orNull = (value: string) => value.trim() || null

/** Treść żądania z poprawnych wartości formularza. Bez kwoty netto dokument nie ma finansów. */
export function toDocumentPayload(
  values: DocumentFormValues,
  contractors: readonly ContractorEntry[],
  original?: Original,
): DocumentPayload {
  const netAmount = parseFormAmount(values.netAmount)
  const roles = getPartyRoles(values, original)
  const parties = [values.seller, values.buyer].flatMap((label, index) => {
    const contractor = contractors.find((entry) => entry.label === label)
    return contractor ? [{ role: roles[index]!, contractorId: contractor.id }] : []
  })
  return {
    type: values.type,
    subtype: values.subtype,
    title: orNull(values.title),
    description: values.description.trim(),
    recipientId: values.recipient,
    archiveNumber: orNull(values.archiveNumber),
    externalNumber: orNull(values.externalNumber),
    documentDate: orNull(values.documentDate),
    finance:
      netAmount === null
        ? null
        : {
            currency: values.currency,
            netAmount,
            vatRate: Number(values.vatRate),
            paymentDueDate: orNull(values.paymentDueDate),
            poCode: orNull(values.poCode),
            poAmount: parseFormAmount(values.poAmount),
            budgetCode: orNull(values.budgetCode),
            budgetNote: orNull(values.overrunJustification),
          },
    parties,
  }
}

/** Pola żądania, które różnią się od wersji wyjściowej (`PATCH` zmienia tylko wysłane). */
export function getChangedPayload(
  before: DocumentPayload,
  after: DocumentPayload,
): Partial<DocumentPayload> {
  return Object.fromEntries(
    Object.entries(after).filter(
      ([key, value]) =>
        JSON.stringify(value) !== JSON.stringify(before[key as keyof DocumentPayload]),
    ),
  )
}

/** Wartości formularza edycji dla dokumentu z API. */
export function toFormValues(
  document: EditableDocument,
  contractors: readonly ContractorEntry[],
): DocumentFormValues {
  const { finance, parties } = document
  const partyLabel = (roles: readonly DocumentPartyRole[]) => {
    const party = findParty(parties, roles)
    return contractors.find((entry) => entry.id === party?.contractorId)?.label ?? party?.name ?? ''
  }
  const amount = (value: number | null | undefined) => (value == null ? '' : formatMoney(value))
  return {
    ...createEmptyDocumentForm(),
    type: document.type,
    subtype: document.subtype ?? '',
    title: document.title,
    externalNumber: document.externalNumber ?? '',
    documentDate: document.documentDate ?? '',
    archiveNumber: document.archiveNumber ?? '',
    recipient: document.recipient?.id ?? '',
    description: document.description,
    ...(finance && {
      netAmount: amount(finance.netAmount),
      vatRate: String(finance.vatRate ?? ''),
      currency: finance.currency,
      poCode: finance.poCode ?? '',
      poAmount: amount(finance.poAmount),
      paymentDueDate: finance.paymentDueDate ?? '',
      budgetCode: finance.budgetCode ?? '',
      overrunJustification: finance.budgetNote ?? '',
    }),
    seller: partyLabel(FIRST_PARTY_ROLES),
    buyer: partyLabel(SECOND_PARTY_ROLES),
  }
}

export interface MergedForm {
  values: DocumentFormValues
  /** Pola zmienione i przez użytkownika, i w międzyczasie na serwerze – zostaje wpis użytkownika. */
  conflicts: DocumentFormFieldName[]
}

/**
 * Łączy wpis użytkownika z nowszą wersją dokumentu: pola nietknięte przez użytkownika dostają
 * wartości z serwera, a zmienione zostają bez zmian.
 */
export function mergeFormValues(
  before: DocumentFormValues,
  current: DocumentFormValues,
  fresh: DocumentFormValues,
): MergedForm {
  const values = { ...current }
  const conflicts: DocumentFormFieldName[] = []
  for (const field of Object.keys(fresh) as DocumentFormFieldName[]) {
    if (current[field] === before[field]) values[field] = fresh[field]
    else if (fresh[field] !== before[field] && fresh[field] !== current[field]) {
      conflicts.push(field)
    }
  }
  return { values, conflicts }
}

const SERVER_FIELDS: Record<string, DocumentFormFieldName> = {
  type: 'type',
  subtype: 'subtype',
  title: 'title',
  description: 'description',
  recipientId: 'recipient',
  archiveNumber: 'archiveNumber',
  externalNumber: 'externalNumber',
  documentDate: 'documentDate',
  finance: 'netAmount',
  'finance.currency': 'currency',
  'finance.netAmount': 'netAmount',
  'finance.vatRate': 'vatRate',
  'finance.paymentDueDate': 'paymentDueDate',
  'finance.poCode': 'poCode',
  'finance.poAmount': 'poAmount',
  'finance.budgetCode': 'budgetCode',
  'finance.budgetNote': 'overrunJustification',
}

/** Pole formularza dla pola z błędu 422; `undefined`, gdy nie ma odpowiednika. */
export function toFormField(
  serverField: string,
  values: Pick<DocumentFormValues, 'seller'>,
): DocumentFormFieldName | undefined {
  const party = /^parties\.(\d+)/.exec(serverField)
  if (party) return party[1] === '0' && values.seller !== '' ? 'seller' : 'buyer'
  return SERVER_FIELDS[serverField]
}
