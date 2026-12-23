import { z } from 'zod'

import { VAT_OPTIONS } from './constants'
import {
  ARCHIVE_NUMBER_MAX_LENGTH,
  budgetCodeSchema,
  currencySchema,
  DESCRIPTION_MAX_LENGTH,
  documentListItemBaseSchema,
  documentSubtypeSchema,
  documentTypeSchema,
  EXTERNAL_NUMBER_MAX_LENGTH,
  isSubtypeOfType,
  MAX_DOCUMENT_AMOUNT,
  purchaseOrderCodeSchema,
  REJECT_REASON_MAX_LENGTH,
  TITLE_MAX_LENGTH,
} from './schemas'
import type { BudgetOption } from './types'
import { calculateGross, getBudgetCheck, parseFormAmount } from './utils/amount'

/** Słowniki i tryb formularza, względem których walidujemy wartości. */
export interface DocumentFormContext {
  /** Id osób do wyboru. */
  recipients: readonly string[]
  /** Etykiety kontrahentów (`ContractorEntry.label`). */
  contractors: readonly string[]
  /** `null` – budżety nie mają backendu: kod jest opcjonalny i sprawdzamy tylko jego format. */
  budgets: readonly BudgetOption[] | null
  /** Przy edycji tytułu nie można wyczyścić; przy rejestracji nadaje go serwer. */
  titleRequired: boolean
}

const optionalText = (label: string, maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength, { error: `${label} może mieć maksymalnie ${maxLength} znaków` })

/** Pole puste albo spełniające warunek (o wymagalności decyduje `getRequiredFields`). */
const emptyOr = (isValid: (value: string) => boolean, message: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === '' || isValid(value), { error: message })

const matches = (schema: z.ZodType) => (value: string) => schema.safeParse(value).success

const isValidAmount = (raw: string) => {
  const amount = parseFormAmount(raw)
  return amount !== null && Number.isFinite(amount) && amount > 0 && amount <= MAX_DOCUMENT_AMOUNT
}

const amountField = () =>
  emptyOr(isValidAmount, 'Podaj kwotę większą od zera').refine(
    (value) =>
      !isValidAmount(value) ||
      Number(parseFormAmount(value)!.toFixed(2)) === parseFormAmount(value),
    { error: 'Podaj kwotę z najwyżej 2 miejscami po przecinku' },
  )

const dateField = () =>
  emptyOr(matches(documentListItemBaseSchema.shape.registeredAt), 'Podaj poprawną datę')

const REQUIRED_MESSAGES = {
  type: 'Wybierz rodzaj dokumentu',
  subtype: 'Wybierz podtyp',
  title: 'Podaj tytuł',
  archiveNumber: 'Podaj numer archiwalny',
  recipient: 'Wybierz odbiorcę',
  description: 'Podaj opis dokumentu',
  netAmount: 'Podaj wartość netto',
  vatRate: 'Wybierz stawkę VAT',
  currency: 'Wybierz walutę',
  poCode: 'Podaj numer PO',
  poAmount: 'Podaj wartość PO',
  paymentDueDate: 'Podaj termin płatności',
  budgetCode: 'Wybierz budżet',
  overrunJustification: 'Podaj uzasadnienie przekroczenia budżetu',
  seller: 'Podaj sprzedawcę',
  buyer: 'Podaj nabywcę',
} satisfies Partial<Record<DocumentFormFieldName, string>>

type RequirableField = keyof typeof REQUIRED_MESSAGES

/**
 * Pola wymagane przy bieżących wartościach. Faktura potrzebuje kompletu danych finansowych
 * i kontrahentów; w pozostałych rodzajach są opcjonalne, ale kwoty nie mogą być niepełne.
 */
export function getRequiredFields(
  values: Partial<DocumentFormValues>,
  ctx: Pick<DocumentFormContext, 'budgets' | 'titleRequired'>,
): ReadonlySet<DocumentFormFieldName> {
  const isFilled = (field: DocumentFormFieldName) => (values[field] ?? '').trim() !== ''
  const required = new Set<RequirableField>([
    'type',
    'subtype',
    'archiveNumber',
    'recipient',
    'description',
  ])
  if (ctx.titleRequired) required.add('title')
  if (values.type === 'invoice') {
    for (const field of ['poCode', 'poAmount', 'paymentDueDate', 'seller', 'buyer'] as const) {
      required.add(field)
    }
    if (ctx.budgets !== null) required.add('budgetCode')
  }
  const hasFinance = (
    ['netAmount', 'poCode', 'poAmount', 'paymentDueDate', 'budgetCode'] as const
  ).some(isFilled)
  if (values.type === 'invoice' || hasFinance) {
    for (const field of ['netAmount', 'vatRate', 'currency'] as const) required.add(field)
  }
  if (isFilled('poAmount')) required.add('poCode')

  const budget = ctx.budgets?.find(({ code }) => code === values.budgetCode) ?? null
  const gross = calculateGross(parseFormAmount(values.netAmount ?? ''), Number(values.vatRate))
  if (getBudgetCheck(gross, budget, values.currency ?? '')?.exceeded) {
    required.add('overrunJustification')
  }
  return required
}

/**
 * Schemat formularza rejestracji i edycji dokumentu. Wartości pól są tekstem (tak jak
 * w inputach); na żądanie do API zamienia je `toDocumentPayload`. Wszystkie reguły pól są
 * „kontynuowalne”, więc reguły międzypolowe (`superRefine`) działają także przy innych błędach.
 *
 * Walidacja klienta to UX – serwer waliduje dane ponownie.
 */
export function createDocumentFormSchema(ctx: DocumentFormContext) {
  return z
    .object({
      type: emptyOr(matches(documentTypeSchema), REQUIRED_MESSAGES.type),
      subtype: emptyOr(matches(documentSubtypeSchema), REQUIRED_MESSAGES.subtype),
      title: optionalText('Tytuł', TITLE_MAX_LENGTH),
      externalNumber: optionalText('Numer wystawcy', EXTERNAL_NUMBER_MAX_LENGTH),
      documentDate: dateField(),
      archiveNumber: optionalText('Numer archiwalny', ARCHIVE_NUMBER_MAX_LENGTH),
      recipient: emptyOr((value) => ctx.recipients.includes(value), REQUIRED_MESSAGES.recipient),
      description: optionalText('Opis', DESCRIPTION_MAX_LENGTH),
      netAmount: amountField(),
      vatRate: emptyOr(
        (value) => VAT_OPTIONS.some((option) => option.value === value),
        REQUIRED_MESSAGES.vatRate,
      ),
      currency: emptyOr(matches(currencySchema), REQUIRED_MESSAGES.currency),
      poCode: emptyOr(matches(purchaseOrderCodeSchema), 'Numer PO w formacie PO-RRRR-NNNN'),
      poAmount: amountField(),
      paymentDueDate: dateField(),
      budgetCode:
        ctx.budgets === null
          ? emptyOr(matches(budgetCodeSchema), 'Kod budżetu w formacie FIN-RRRR-NN')
          : emptyOr(
              (value) => ctx.budgets!.some((budget) => budget.code === value),
              REQUIRED_MESSAGES.budgetCode,
            ),
      /** Ten sam limit co notatka wpisu historii, w której zapisujemy uzasadnienie. */
      overrunJustification: optionalText('Uzasadnienie', REJECT_REASON_MAX_LENGTH),
      seller: emptyOr(
        (value) => ctx.contractors.includes(value),
        'Wybierz kontrahenta ze słownika',
      ),
      buyer: emptyOr((value) => ctx.contractors.includes(value), 'Wybierz kontrahenta ze słownika'),
    })
    .superRefine((values, issueCtx) => {
      const issue = (path: DocumentFormFieldName, message: string) =>
        issueCtx.addIssue({ code: 'custom', path: [path], message })

      for (const field of getRequiredFields(values, ctx)) {
        if (values[field] === '') issue(field, REQUIRED_MESSAGES[field as RequirableField])
      }

      const type = documentTypeSchema.safeParse(values.type)
      const subtype = documentSubtypeSchema.safeParse(values.subtype)
      if (type.success && subtype.success && !isSubtypeOfType(subtype.data, type.data)) {
        issue('subtype', 'Podtyp nie pasuje do rodzaju dokumentu')
      }

      const gross = calculateGross(parseFormAmount(values.netAmount), Number(values.vatRate))
      const poAmount = parseFormAmount(values.poAmount)
      if (gross !== null && gross > MAX_DOCUMENT_AMOUNT) {
        issue('netAmount', 'Kwota jest zbyt duża')
      }
      // P9: pozostało z PO nie może być ujemne (serwer też to odrzuca).
      if (gross !== null && isValidAmount(values.poAmount) && poAmount! < gross) {
        issue('poAmount', 'Wartość PO nie może być mniejsza niż wartość brutto')
      }
    })
}

/** Wartości pól formularza – zawsze tekst; puste pole to `''`. */
export interface DocumentFormValues {
  type: string
  subtype: string
  title: string
  externalNumber: string
  documentDate: string
  archiveNumber: string
  /** Id osoby. */
  recipient: string
  description: string
  netAmount: string
  vatRate: string
  currency: string
  poCode: string
  poAmount: string
  paymentDueDate: string
  budgetCode: string
  overrunJustification: string
  /** Etykieta pierwszej strony dokumentu (sprzedawca, wykonawca, wynajmujący). */
  seller: string
  /** Etykieta drugiej strony (nabywca, zamawiający, najemca). */
  buyer: string
}
export type DocumentFormFieldName = keyof DocumentFormValues

/** Nazwy pól w komunikatach, np. przy konflikcie edycji. */
export const DOCUMENT_FORM_FIELD_LABELS: Record<DocumentFormFieldName, string> = {
  type: 'Rodzaj dokumentu',
  subtype: 'Podtyp',
  title: 'Tytuł',
  externalNumber: 'Numer wystawcy',
  documentDate: 'Data wystawienia',
  archiveNumber: 'Numer archiwalny',
  recipient: 'Odbiorca (w firmie)',
  description: 'Opis',
  netAmount: 'Wartość netto',
  vatRate: 'VAT',
  currency: 'Waluta',
  poCode: 'Numer PO',
  poAmount: 'Wartość PO',
  paymentDueDate: 'Termin płatności',
  budgetCode: 'Budżet',
  overrunJustification: 'Uzasadnienie przekroczenia',
  seller: 'Pierwsza strona',
  buyer: 'Druga strona',
}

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
      'title',
      'externalNumber',
      'documentDate',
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
    description: 'Strony dokumentu',
    fields: ['seller', 'buyer'],
  },
  { id: 'attachments', title: 'Załączniki', description: 'Pliki dokumentu', fields: [] },
]

/** Początkowe wartości formularza (VAT 23%, PLN). */
export function createEmptyDocumentForm(): DocumentFormValues {
  return {
    type: '',
    subtype: '',
    title: '',
    externalNumber: '',
    documentDate: '',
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
