import { z } from 'zod'

/** Górna granica kwot w danych – chroni przed absurdalnymi wartościami. */
const MAX_AMOUNT = 1e12

const isoDateSchema = z.iso.date()
/** Data z godziną w czasie lokalnym użytkownika (bez strefy), np. `2026-11-18T10:00:00`. */
const isoDateTimeSchema = z.iso.datetime({ local: true })

/** Typ sprawy wymagającej uwagi (etykiety składa UI). */
export const attentionTypeSchema = z.enum([
  'approval',
  'decree',
  'mention',
  'completion',
  'payment-due',
  'update',
])

/**
 * Czas sprawy – z niego UI składa etykietę kolumny „Kiedy” i ustala pilność:
 * - `due` – termin działania (np. dekretacji, płatności); pilne, gdy upływa w ciągu 2 dni,
 * - `received` – kiedy sprawa się pojawiła („2 godz. temu”, „wczoraj”),
 * - `waiting` – od kiedy czeka na reakcję („od 2 dni”),
 * - `date` – data powiązana ze sprawą, np. koniec zastępstwa („20 lis”).
 */
export const attentionTimingSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('due'), date: isoDateSchema }),
  z.object({ kind: z.literal('received'), at: isoDateTimeSchema }),
  z.object({ kind: z.literal('waiting'), since: isoDateTimeSchema }),
  z.object({ kind: z.literal('date'), date: isoDateSchema }),
])

/** Zastępstwo – sprawa trafiła do użytkownika w imieniu innej osoby. */
export const attentionSubstitutionSchema = z.object({
  person: z.string().min(1).max(100),
  /** Imię i nazwisko w bierniku do podpisu KPI („za Martę Wiśniewską”). */
  personAccusative: z.string().min(1).max(100),
})

export const attentionItemSchema = z
  .object({
    id: z.string().min(1).max(64),
    type: attentionTypeSchema,
    title: z.string().min(1).max(200),
    /** Numer dokumentu w EOD, np. `DOC-2026-00191`. */
    documentNumber: z.string().regex(/^DOC-\d{4}-\d{5}$/),
    /**
     * Id dokumentu w EOD (`doc-00183`) do linku „Otwórz dokument”; `null`, gdy dokument
     * nie jest dostępny w module dokumentów.
     */
    documentId: z
      .string()
      .regex(/^doc-\d{5}$/)
      .nullable()
      .default(null),
    /** Kontrahent albo dział, np. „Cloudly Sp. z o.o.”, „Dział prawny”. */
    party: z.string().min(1).max(200),
    amount: z.number().finite().min(0).max(MAX_AMOUNT).optional(),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .default('PLN'),
    description: z.string().min(1).max(500),
    unread: z.boolean(),
    timing: attentionTimingSchema,
    substitution: attentionSubstitutionSchema.optional(),
  })
  .refine((item) => !item.documentId || item.documentNumber.endsWith(item.documentId.slice(4)), {
    message: 'documentId nie odpowiada numerowi dokumentu',
    path: ['documentId'],
  })

export const myCenterDataSchema = z.object({
  /** Chwila, względem której liczone są terminy i etykiety czasu („teraz” serwera). */
  asOf: isoDateTimeSchema,
  items: z
    .array(attentionItemSchema)
    .max(500)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, {
      message: 'Zduplikowana sprawa',
    }),
})
