import { z } from 'zod'

import { VAT_OPTIONS } from './constants'
import {
  ARCHIVE_NUMBER_MAX_LENGTH,
  currencySchema,
  DESCRIPTION_MAX_LENGTH,
  documentListItemBaseSchema,
  documentNumberSchema,
  documentSubtypeSchema,
  documentTypeSchema,
  isSubtypeOfType,
  MAX_DOCUMENT_AMOUNT,
  purchaseOrderCodeSchema,
  REJECT_REASON_MAX_LENGTH,
} from './schemas'
import type { BudgetOption } from './types'
import { calculateGross, getBudgetCheck, parseFormAmount } from './utils/amount'

/** Słowniki, względem których walidujemy wybory użytkownika (dane z serwera/mocka). */
export interface DocumentFormContext {
  recipients: readonly string[]
  contractors: readonly string[]
  /**
   * Numery już istniejących dokumentów – kontrola unikalności (P11).
   * TODO(Faza 3): usunąć – unikalność rozstrzyga serwer (409 → błąd pola `number`).
   */
  takenNumbers: readonly string[]
  budgets: readonly BudgetOption[]
}

const required = (message: string) => z.string().trim().min(1, { error: message })

/** Wartość ze słownika/enumu – `refine` (a nie `z.enum`) nie przerywa reguł międzypolowych. */
const oneOf = (allowed: (value: string) => boolean, message: string) =>
  z.string().refine(allowed, { error: message })

const isValidAmount = (raw: string) => {
  const amount = parseFormAmount(raw)
  return amount !== null && Number.isFinite(amount) && amount > 0 && amount <= MAX_DOCUMENT_AMOUNT
}

const amountField = (emptyMessage: string) =>
  required(emptyMessage).refine(isValidAmount, { error: 'Podaj kwotę większą od zera' })

const dateField = (message: string) =>
  z
    .string()
    .refine((value) => documentListItemBaseSchema.shape.registeredAt.safeParse(value).success, {
      error: message,
    })

/**
 * Schemat formularza „Dodaj dokument”. Wartości pól są tekstem (tak jak w inputach); kwoty
 * zamienia na liczby `parseFormAmount`. Wszystkie reguły pól są „kontynuowalne”, więc reguły
 * międzypolowe (`superRefine`) działają także, gdy inne pola są jeszcze puste.
 *
 * Walidacja klienta to UX – serwer (Faza 3) waliduje dane ponownie.
 */
export function createDocumentFormSchema(ctx: DocumentFormContext) {
  return z
    .object({
      type: oneOf(
        (value) => documentTypeSchema.safeParse(value).success,
        'Wybierz rodzaj dokumentu',
      ),
      subtype: oneOf((value) => documentSubtypeSchema.safeParse(value).success, 'Wybierz podtyp'),
      registeredAt: dateField('Podaj datę rejestracji'),
      number: required('Podaj numer dokumentu')
        .refine((value) => documentNumberSchema.safeParse(value).success, {
          error: 'Numer w formacie DOC-RRRR-NNNNN',
        })
        .refine((value) => !ctx.takenNumbers.includes(value), {
          error: 'Dokument o tym numerze już istnieje',
        }),
      archiveNumber: required('Podaj numer archiwalny').max(ARCHIVE_NUMBER_MAX_LENGTH, {
        error: `Numer archiwalny może mieć maksymalnie ${ARCHIVE_NUMBER_MAX_LENGTH} znaków`,
      }),
      recipient: oneOf((value) => ctx.recipients.includes(value), 'Wybierz odbiorcę'),
      description: required('Podaj opis dokumentu').max(DESCRIPTION_MAX_LENGTH, {
        error: `Opis może mieć maksymalnie ${DESCRIPTION_MAX_LENGTH} znaków`,
      }),
      netAmount: amountField('Podaj wartość netto'),
      vatRate: oneOf(
        (value) => VAT_OPTIONS.some((option) => option.value === value),
        'Wybierz stawkę VAT',
      ),
      currency: oneOf((value) => currencySchema.safeParse(value).success, 'Wybierz walutę'),
      poCode: required('Podaj numer PO').refine(
        (value) => purchaseOrderCodeSchema.safeParse(value).success,
        { error: 'Numer PO w formacie PO-RRRR-NNNN' },
      ),
      poAmount: amountField('Podaj wartość PO'),
      paymentDueDate: dateField('Podaj termin płatności'),
      budgetCode: oneOf(
        (value) => ctx.budgets.some((budget) => budget.code === value),
        'Wybierz budżet',
      ),
      /** Ten sam limit co notatka wpisu historii, w której zapisujemy uzasadnienie. */
      overrunJustification: z
        .string()
        .trim()
        .max(REJECT_REASON_MAX_LENGTH, {
          error: `Uzasadnienie może mieć maksymalnie ${REJECT_REASON_MAX_LENGTH} znaków`,
        }),
      seller: required('Podaj sprzedawcę').refine((value) => ctx.contractors.includes(value), {
        error: 'Wybierz kontrahenta ze słownika',
      }),
      buyer: required('Podaj nabywcę').refine((value) => ctx.contractors.includes(value), {
        error: 'Wybierz kontrahenta ze słownika',
      }),
    })
    .superRefine((values, issueCtx) => {
      const issue = (path: string, message: string) =>
        issueCtx.addIssue({ code: 'custom', path: [path], message })

      const type = documentTypeSchema.safeParse(values.type)
      const subtype = documentSubtypeSchema.safeParse(values.subtype)
      if (type.success && subtype.success && !isSubtypeOfType(subtype.data, type.data)) {
        issue('subtype', 'Podtyp nie pasuje do rodzaju dokumentu')
      }

      const gross = calculateGross(parseFormAmount(values.netAmount), Number(values.vatRate))
      const poAmount = parseFormAmount(values.poAmount)
      // P9: pozostało z PO nie może być ujemne (schemat finansów odrzuca ujemne `remaining`).
      if (gross !== null && isValidAmount(values.poAmount) && poAmount! < gross) {
        issue('poAmount', 'Wartość PO nie może być mniejsza niż wartość brutto')
      }

      const budget = ctx.budgets.find((item) => item.code === values.budgetCode) ?? null
      const check = getBudgetCheck(gross, budget, values.currency)
      if (check?.exceeded && values.overrunJustification.trim() === '') {
        issue('overrunJustification', 'Podaj uzasadnienie przekroczenia budżetu')
      }
    })
}

type DocumentFormSchema = ReturnType<typeof createDocumentFormSchema>
export type DocumentFormValues = z.input<DocumentFormSchema>
export type DocumentFormFieldName = keyof DocumentFormValues

/* Kroki kreatora */

export type DocumentFormStepId = 'info' | 'finance' | 'parties' | 'attachments'

export interface DocumentFormStep {
  id: DocumentFormStepId
  title: string
  description: string
  /** Pola walidowane przed przejściem dalej (kolejność = kolejność w formularzu). */
  fields: readonly DocumentFormFieldName[]
}

/** Kroki kreatora – kolejność = kolejność w stepperze. */
export const DOCUMENT_FORM_STEPS: readonly DocumentFormStep[] = [
  {
    id: 'info',
    title: 'Informacje',
    description: 'Typ, numery, opis',
    fields: [
      'type',
      'subtype',
      'registeredAt',
      'number',
      'archiveNumber',
      'recipient',
      'description',
    ],
  },
  {
    id: 'finance',
    title: 'Dane finansowe',
    description: 'Kwoty i zamówienie PO',
    fields: [
      'netAmount',
      'vatRate',
      'currency',
      'poCode',
      'poAmount',
      'paymentDueDate',
      'budgetCode',
      'overrunJustification',
    ],
  },
  {
    id: 'parties',
    title: 'Kontrahenci',
    description: 'Sprzedawca i nabywca',
    fields: ['seller', 'buyer'],
  },
  { id: 'attachments', title: 'Załączniki', description: 'Pliki dokumentu', fields: [] },
]

/** Początkowe wartości formularza (data rejestracji = dziś, VAT 23%, PLN). */
export function createEmptyDocumentForm(today: string): DocumentFormValues {
  return {
    type: '',
    subtype: '',
    registeredAt: today,
    number: '',
    archiveNumber: '',
    recipient: '',
    description: '',
    netAmount: '',
    vatRate: '23',
    currency: 'PLN',
    poCode: '',
    poAmount: '',
    paymentDueDate: '',
    budgetCode: '',
    overrunJustification: '',
    seller: '',
    buyer: '',
  }
}
