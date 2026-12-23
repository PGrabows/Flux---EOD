import { z } from 'zod'

/** Kolejność wartości = kolejność w panelu filtrów. */
export const documentStatusSchema = z.enum([
  'draft',
  'in-approval',
  'approved',
  'rejected',
  'completed',
])

export const documentTypeSchema = z.enum(['contract', 'invoice', 'regulation', 'annex', 'protocol'])

/** Podtypy mają globalnie unikalne slugi – przynależność do rodzaju opisuje mapa poniżej. */
export const documentSubtypeSchema = z.enum([
  'service-agreement',
  'lease',
  'specific-work',
  'nda',
  'vat',
  'cost',
  'correction',
  'proforma',
  'work-rules',
  'remuneration',
  'social-fund',
  'price-change',
  'term-extension',
  'scope-change',
  'acceptance',
  'handover',
  'meeting',
])

type DocumentTypeValue = z.infer<typeof documentTypeSchema>
type DocumentSubtypeValue = z.infer<typeof documentSubtypeSchema>

export const DOCUMENT_SUBTYPES_BY_TYPE: Readonly<
  Record<DocumentTypeValue, readonly DocumentSubtypeValue[]>
> = {
  contract: ['service-agreement', 'lease', 'specific-work', 'nda'],
  invoice: ['vat', 'cost', 'correction', 'proforma'],
  regulation: ['work-rules', 'remuneration', 'social-fund'],
  annex: ['price-change', 'term-extension', 'scope-change'],
  protocol: ['acceptance', 'handover', 'meeting'],
}

export function isSubtypeOfType(subtype: DocumentSubtypeValue, type: DocumentTypeValue): boolean {
  return DOCUMENT_SUBTYPES_BY_TYPE[type].includes(subtype)
}

/** Górna granica kwot (dokumentów i filtrów) – chroni przed absurdalnymi wartościami. */
export const MAX_DOCUMENT_AMOUNT = 1e12

/** Maksymalna długość frazy kontrahenta w filtrze. */
export const CONTRACTOR_QUERY_MAX_LENGTH = 100

export const currencySchema = z.enum(['PLN', 'EUR', 'USD'])

/** NIP: dokładnie 10 cyfr, bez separatorów. */
export const nipSchema = z.string().regex(/^\d{10}$/)

/** Numer dokumentu w EOD, np. `DOC-2026-00183` (po 99 999 dokumentach w roku – więcej cyfr). */
export const documentNumberSchema = z.string().regex(/^DOC-\d{4}-\d{5,}$/)

/** Osoba w dokumencie; działu może nie mieć przypisanego. */
const documentPersonSchema = z.object({
  name: z.string().min(1),
  department: z.string().min(1).nullable(),
})

/** Numer zamówienia PO, np. `PO-2026-0312`. */
export const purchaseOrderCodeSchema = z.string().regex(/^PO-\d{4}-\d{4}$/)

/**
 * Pola wiersza listy bez reguł międzypolowych. Zod 4 nie pozwala na `.extend` schematu
 * z `.refine`, dlatego szczegóły dokumentu rozszerzają ten schemat bazowy.
 */
export const documentListItemBaseSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  number: documentNumberSchema,
  type: documentTypeSchema,
  subtype: documentSubtypeSchema.nullable(),
  author: documentPersonSchema.nullable(),
  /**
   * ISO 8601: czas lokalny bez strefy (np. `2026-10-28T14:32:00`) albo ze strefą
   * (`…Z`, `…+02:00`). Niepoprawne daty kalendarzowe (np. 30 lutego) są odrzucane.
   */
  modifiedAt: z.iso.datetime({ local: true, offset: true }),
  /** Data rejestracji `YYYY-MM-DD`. */
  registeredAt: z.iso.date(),
  status: documentStatusSchema,
  /** Odbiorca w firmie. */
  recipient: documentPersonSchema.nullable(),
  /** Kontrahent zewnętrzny – brak np. dla wewnętrznych regulaminów. */
  contractor: z
    .object({
      name: z.string().min(1),
      nip: nipSchema.nullable(),
    })
    .nullable(),
  value: z
    .object({
      amount: z.number().finite().nonnegative().max(MAX_DOCUMENT_AMOUNT),
      currency: currencySchema,
    })
    .nullable(),
})

export const documentListItemSchema = documentListItemBaseSchema.refine(
  (document) => document.subtype === null || isSubtypeOfType(document.subtype, document.type),
  { message: 'Podtyp nie pasuje do rodzaju dokumentu', path: ['subtype'] },
)

export const documentListSchema = z.array(documentListItemSchema)

/** Format `YYYY-MM-DD` z 4-cyfrowym rokiem i istniejącym dniem (np. bez 30 lutego). */
const filterDateSchema = z.iso.date({ error: 'Podaj poprawną datę (RRRR-MM-DD)' }).nullable()
const filterAmountSchema = z
  .number({ error: 'Podaj poprawną kwotę' })
  .max(MAX_DOCUMENT_AMOUNT, { error: 'Kwota jest zbyt duża' })
  // Serwer przechowuje kwoty w groszach i odrzuca dokładniejsze wartości.
  .refine((amount) => Number(amount.toFixed(2)) === amount, {
    error: 'Podaj kwotę z najwyżej 2 miejscami po przecinku',
  })
  .nullable()

/**
 * Kryteria panelu filtrów (bez frazy wyszukiwania) – jedyne źródło typu `DocumentFilterCriteria`.
 * Niepoprawne wartości pól (np. nieistniejąca data, kwota nieskończona) są odrzucane z komunikatem.
 */
export const documentFilterCriteriaSchema = z
  .object({
    statuses: z.array(documentStatusSchema).readonly(),
    type: documentTypeSchema.nullable(),
    subtype: documentSubtypeSchema.nullable(),
    /** `YYYY-MM-DD`, włącznie. */
    registeredFrom: filterDateSchema,
    /** `YYYY-MM-DD`, włącznie. */
    registeredTo: filterDateSchema,
    /** Odbiorca w firmie: filtruje `id`, nazwa służy do chipa. */
    recipient: z.object({ id: z.string().min(1), name: z.string().min(1) }).nullable(),
    /** Fraza dopasowywana do nazwy kontrahenta lub NIP. */
    contractorQuery: z.string().max(CONTRACTOR_QUERY_MAX_LENGTH),
    /** Waluta, której dotyczy zakres wartości. */
    currency: currencySchema,
    valueMin: filterAmountSchema,
    valueMax: filterAmountSchema,
  })
  .superRefine((criteria, ctx) => {
    const { type, subtype, valueMin, valueMax, registeredFrom, registeredTo } = criteria
    if (subtype !== null && (type === null || !isSubtypeOfType(subtype, type))) {
      ctx.addIssue({
        code: 'custom',
        path: ['subtype'],
        message: 'Podtyp nie pasuje do rodzaju dokumentu',
      })
    }
    if ((valueMin !== null && valueMin < 0) || (valueMax !== null && valueMax < 0)) {
      ctx.addIssue({ code: 'custom', path: ['value'], message: 'Wartość nie może być ujemna' })
    } else if (valueMin !== null && valueMax !== null && valueMin > valueMax) {
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: 'Wartość „od” nie może być większa niż „do”',
      })
    }
    // Daty YYYY-MM-DD porównujemy tekstowo – kolejność leksykograficzna = chronologiczna.
    if (registeredFrom !== null && registeredTo !== null && registeredFrom > registeredTo) {
      ctx.addIssue({
        code: 'custom',
        path: ['registeredAt'],
        message: 'Data „od” nie może być późniejsza niż „do”',
      })
    }
  })

/* ------------------------------------------------------------------------------------------ */
/* Szczegóły dokumentu                                                                         */
/* ------------------------------------------------------------------------------------------ */

const isoDateTimeSchema = z.iso.datetime({ local: true, offset: true })

/**
 * Identyfikator dokumentu z trasy: UUID z serwera albo `doc-00183` w danych demo – chroni przed
 * dowolnym tekstem w URL.
 */
export const documentIdSchema = z.union([z.guid(), z.string().regex(/^doc-\d{5}$/)])

/** Zakładki widoku szczegółów – kolejność = kolejność na pasku zakładek. */
export const DOCUMENT_TABS = ['info', 'finance', 'attachments', 'comments', 'history'] as const

export const documentTabSchema = z.enum(DOCUMENT_TABS)

export const workflowStepKindSchema = z.enum([
  'registration',
  'description',
  'approval',
  'execution',
])

export const workflowStepStateSchema = z.enum(['completed', 'current', 'pending', 'rejected'])

export const workflowStepSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(100),
  kind: workflowStepKindSchema,
  /** Osoba albo komórka odpowiedzialna za etap (np. „Dział księgowości”). */
  assignee: z.string().min(1).max(100),
  state: workflowStepStateSchema,
  startedAt: isoDateTimeSchema.nullable(),
  completedAt: isoDateTimeSchema.nullable(),
})

export const documentPartyRoleSchema = z.enum([
  'seller',
  'buyer',
  'contractor',
  'client',
  'lessor',
  'lessee',
])

export const documentPartySchema = z.object({
  name: z.string().min(1).max(200),
  nip: nipSchema.nullable(),
  role: documentPartyRoleSchema,
})

const financeAmountSchema = z.number().finite().nonnegative().max(MAX_DOCUMENT_AMOUNT)

/** Kod budżetu, np. `FIN-2026-01`. */
export const budgetCodeSchema = z.string().regex(/^[A-Z]{2,10}-\d{4}-\d{2}$/)

export const documentFinanceSchema = z.object({
  netAmount: financeAmountSchema.nullable(),
  /** Stawka VAT w procentach, np. `23`. */
  vatRate: z.number().min(0).max(100).nullable(),
  vatAmount: financeAmountSchema.nullable(),
  grossAmount: financeAmountSchema,
  currency: currencySchema,
  paymentDueDate: z.iso.date().nullable(),
  purchaseOrder: z
    .object({
      code: purchaseOrderCodeSchema,
      amount: financeAmountSchema.nullable(),
      remaining: financeAmountSchema.nullable(),
    })
    .nullable(),
  budget: z
    .object({
      code: budgetCodeSchema,
      /** Nazwa i stan są `null`, dopóki budżety nie mają backendu (serwer zna tylko kod). */
      name: z.string().min(1).max(200).nullable(),
      /** Może być ujemne – zaksięgowanie przekroczy budżet. */
      remainingAfterPosting: z
        .number()
        .finite()
        .min(-MAX_DOCUMENT_AMOUNT)
        .max(MAX_DOCUMENT_AMOUNT)
        .nullable(),
      /** Uzasadnienie przekroczenia budżetu. */
      note: z.string().min(1).max(1000).nullish(),
    })
    .nullable(),
})

/** Dozwolone typy załączników (rzeczywisty typ i tak weryfikuje serwer). */
export const attachmentMimeTypeSchema = z.enum(['application/pdf', 'image/png', 'image/jpeg'])

/** Maksymalna liczba załączników dokumentu. */
export const MAX_ATTACHMENTS = 50

/** Maksymalny rozmiar załącznika – 16 MB. */
export const MAX_ATTACHMENT_SIZE_BYTES = 16 * 1024 * 1024

export const documentAttachmentSchema = z.object({
  id: z.string().min(1).max(64),
  /** Sama nazwa pliku – bez separatorów ścieżki i znaku NUL (dane niezaufane). */
  fileName: z
    .string()
    .min(1)
    .max(255)
    .refine((name) => !/[/\\\0]/.test(name), { message: 'Niepoprawna nazwa pliku' }),
  mimeType: attachmentMimeTypeSchema,
  sizeBytes: z.number().int().positive().max(MAX_ATTACHMENT_SIZE_BYTES),
  uploadedBy: z.string().min(1).max(100),
  uploadedAt: isoDateTimeSchema,
})

export const COMMENT_MAX_LENGTH = 2000
export const REJECT_REASON_MAX_LENGTH = 1000
export const DESCRIPTION_MAX_LENGTH = 2000
export const ARCHIVE_NUMBER_MAX_LENGTH = 50
export const EXTERNAL_NUMBER_MAX_LENGTH = 100
export const TITLE_MAX_LENGTH = 255
export const CONTRACTOR_NAME_MAX_LENGTH = 200

export const documentCommentSchema = z.object({
  id: z.string().min(1).max(64),
  author: z.string().min(1).max(100),
  createdAt: isoDateTimeSchema,
  body: z.string().min(1).max(COMMENT_MAX_LENGTH),
})

export const documentHistoryEntrySchema = z.object({
  id: z.string().min(1).max(64),
  at: isoDateTimeSchema,
  actor: z.string().min(1).max(100),
  text: z.string().min(1).max(300),
  /** Np. powód odrzucenia. */
  note: z.string().min(1).max(REJECT_REASON_MAX_LENGTH).nullable(),
})

/** Treść nowego komentarza (formularz) – walidowana ponownie w warstwie API. */
export const commentBodySchema = z
  .string()
  .trim()
  .min(1, { error: 'Wpisz treść komentarza' })
  .max(COMMENT_MAX_LENGTH, {
    error: `Komentarz może mieć maksymalnie ${COMMENT_MAX_LENGTH} znaków`,
  })

/** Powód odrzucenia dokumentu (dialog) – walidowany ponownie w warstwie API. */
export const rejectReasonSchema = z
  .string()
  .trim()
  .min(1, { error: 'Podaj powód odrzucenia' })
  .max(REJECT_REASON_MAX_LENGTH, {
    error: `Powód może mieć maksymalnie ${REJECT_REASON_MAX_LENGTH} znaków`,
  })

/** Pola szczegółów spoza wiersza listy (mock: `mocks/document-details.json`). */
export const documentDetailsExtraSchema = z.object({
  id: documentIdSchema,
  /** Dokładny moment rejestracji; data musi być równa `registeredAt` z listy. */
  registeredDateTime: isoDateTimeSchema,
  description: z.string().min(1).max(DESCRIPTION_MAX_LENGTH),
  archiveNumber: z.string().min(1).max(ARCHIVE_NUMBER_MAX_LENGTH).nullable(),
  /** Numer nadany przez wystawcę, np. numer faktury. */
  externalNumber: z.string().min(1).max(EXTERNAL_NUMBER_MAX_LENGTH).nullish(),
  /** Data wystawienia dokumentu. */
  documentDate: z.iso.date().nullish(),
  /** Serwer pozwala edytować (uprawnienie, zakres i status); w demo brak. */
  canEdit: z.boolean().optional(),
  parties: z.array(documentPartySchema).max(10),
  finance: documentFinanceSchema.nullable(),
  workflow: z.array(workflowStepSchema).min(1).max(10),
  attachments: z.array(documentAttachmentSchema).max(MAX_ATTACHMENTS),
  comments: z.array(documentCommentSchema).max(500),
  history: z.array(documentHistoryEntrySchema).max(500),
})

/** Tolerancja zaokrągleń kwot (netto + VAT ≈ brutto). */
const AMOUNT_TOLERANCE = 0.005

type WorkflowStepValue = z.infer<typeof workflowStepSchema>

function hasUniqueIds(items: readonly { id: string }[]): boolean {
  return new Set(items.map((item) => item.id)).size === items.length
}

/** Kolejność stanów: completed* (current|rejected)? pending*. */
function isWorkflowOrderValid(steps: readonly WorkflowStepValue[]): boolean {
  let phase: 'completed' | 'active' | 'pending' = 'completed'
  for (const step of steps) {
    if (step.state === 'completed') {
      if (phase !== 'completed') return false
    } else if (step.state === 'current' || step.state === 'rejected') {
      if (phase !== 'completed') return false
      phase = 'active'
    } else {
      phase = 'pending'
    }
  }
  return true
}

/** Wymagane daty zależne od stanu etapu. */
function hasRequiredStepDates(step: WorkflowStepValue): boolean {
  switch (step.state) {
    case 'completed':
    case 'rejected':
      return step.startedAt !== null && step.completedAt !== null
    case 'current':
      return step.startedAt !== null && step.completedAt === null
    case 'pending':
      return step.startedAt === null && step.completedAt === null
  }
}

/** Zgodność statusu dokumentu ze stanem obiegu. */
function isStatusConsistentWithWorkflow(
  status: z.infer<typeof documentStatusSchema>,
  steps: readonly WorkflowStepValue[],
): boolean {
  const current = steps.filter((step) => step.state === 'current')
  const rejected = steps.filter((step) => step.state === 'rejected')
  const approvals = steps.filter((step) => step.kind === 'approval')
  switch (status) {
    case 'in-approval':
      return rejected.length === 0 && current.length === 1 && current[0]!.kind === 'approval'
    case 'rejected':
      return rejected.length === 1 && current.length === 0
    case 'draft':
      return (
        rejected.length === 0 &&
        current.length === 1 &&
        (current[0]!.kind === 'registration' || current[0]!.kind === 'description')
      )
    case 'approved':
      return rejected.length === 0 && approvals.every((step) => step.state === 'completed')
    case 'completed':
      return steps.every((step) => step.state === 'completed')
  }
}

/** Pełne szczegóły dokumentu = wiersz listy + pola szczegółów, z regułami spójności. */
export const documentDetailsSchema = documentListItemBaseSchema
  .extend(documentDetailsExtraSchema.shape)
  .superRefine((document, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: 'custom', path, message })

    if (document.subtype !== null && !isSubtypeOfType(document.subtype, document.type)) {
      issue(['subtype'], 'Podtyp nie pasuje do rodzaju dokumentu')
    }
    for (const key of ['workflow', 'attachments', 'comments', 'history'] as const) {
      if (!hasUniqueIds(document[key])) issue([key], 'Identyfikatory nie są unikalne')
    }
    if (document.registeredDateTime.slice(0, 10) !== document.registeredAt) {
      issue(['registeredDateTime'], 'Data rejestracji nie zgadza się z datą z listy')
    }

    const { finance, value } = document
    if ((finance === null) !== (value === null)) {
      issue(['finance'], 'Dane finansowe muszą odpowiadać wartości dokumentu')
    } else if (finance !== null && value !== null) {
      if (finance.grossAmount !== value.amount) {
        issue(['finance', 'grossAmount'], 'Kwota brutto różni się od wartości dokumentu')
      }
      if (finance.currency !== value.currency) {
        issue(['finance', 'currency'], 'Waluta różni się od waluty dokumentu')
      }
      if (
        finance.netAmount !== null &&
        finance.vatAmount !== null &&
        Math.abs(finance.netAmount + finance.vatAmount - finance.grossAmount) > AMOUNT_TOLERANCE
      ) {
        issue(['finance'], 'Netto + VAT nie daje kwoty brutto')
      }
    }

    if (!isWorkflowOrderValid(document.workflow)) {
      issue(['workflow'], 'Niepoprawna kolejność etapów obiegu')
    }
    document.workflow.forEach((step, index) => {
      if (!hasRequiredStepDates(step)) {
        issue(['workflow', index], 'Brak wymaganych dat etapu')
      }
    })
    if (!isStatusConsistentWithWorkflow(document.status, document.workflow)) {
      issue(['status'], 'Status nie zgadza się z obiegiem dokumentu')
    }
  })
