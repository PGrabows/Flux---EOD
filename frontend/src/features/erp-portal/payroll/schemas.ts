import { z } from 'zod'

import {
  erpCurrencySchema,
  erpIdSchema,
  erpIsoDateSchema,
  erpIsoDateTimeSchema,
  erpMinorAmountSchema,
  erpMonthSchema,
  erpTitleSchema,
} from '../schemas'

/*
 * Dane zakładki „Wynagrodzenia”. Kwoty w groszach (`erpMinorAmountSchema` – wspólny kontrakt
 * portalu); na złote zamienia dopiero formatowanie.
 */

/** Kwota w groszach, nieujemna – brutto i składniki (znak składnika wynika z `kind`). */
export const payrollMinorAmountSchema = erpMinorAmountSchema.min(0)

/** Składnik paska: przychód (`earning` – wchodzi do brutto) albo potrącenie (`deduction`). */
export const payrollComponentSchema = z.object({
  id: erpIdSchema,
  label: erpTitleSchema,
  kind: z.enum(['earning', 'deduction']),
  amountMinor: payrollMinorAmountSchema,
})

type PayrollComponentInput = z.infer<typeof payrollComponentSchema>

/** Suma składników danego rodzaju (w groszach). */
export function sumPayrollComponents(
  components: readonly PayrollComponentInput[],
  kind: PayrollComponentInput['kind'],
): number {
  return components
    .filter((component) => component.kind === kind)
    .reduce((sum, component) => sum + component.amountMinor, 0)
}

/**
 * Pasek wypłaty za miesiąc rozliczeniowy. Serwer podaje brutto i netto osobno – sprawdzamy,
 * że zgadzają się ze składnikami (brutto = Σ przychodów, netto = brutto − Σ potrąceń), żeby
 * „Skład wynagrodzenia” zawsze się sumował. Netto może być ujemne (korekta, np. potrącenie
 * nadpłaty) – widok pokazuje je z minusem, nie odrzuca danych.
 */
export const payslipSchema = z
  .object({
    id: erpIdSchema,
    period: erpMonthSchema,
    paidOn: erpIsoDateSchema,
    grossMinor: payrollMinorAmountSchema,
    netMinor: erpMinorAmountSchema,
    /** Dopisek w kolumnie „Uwagi”, np. „Premia kwartalna”. */
    note: z.string().min(1).max(60).nullable().default(null),
    components: z.array(payrollComponentSchema).min(1).max(50),
  })
  .refine((slip) => sumPayrollComponents(slip.components, 'earning') === slip.grossMinor, {
    message: 'Brutto nie jest sumą przychodów',
    path: ['grossMinor'],
  })
  .refine(
    (slip) =>
      slip.grossMinor - sumPayrollComponents(slip.components, 'deduction') === slip.netMinor,
    { message: 'Netto nie jest różnicą brutto i potrąceń', path: ['netMinor'] },
  )

/** Dokument podatkowy do pobrania (PIT-11, roczne zestawienie). */
export const taxDocumentSchema = z.object({
  id: erpIdSchema,
  title: erpTitleSchema,
  publishedOn: erpIsoDateSchema,
})

export const payrollDataSchema = z.object({
  /** Chwila serwera – „ostatnia wypłata” (`paidOn <= asOf`) i rok w KPI „Wypłacono w …”. */
  asOf: erpIsoDateTimeSchema,
  currency: erpCurrencySchema,
  /** Najbliższa wypłata; `null` – nieustalona. */
  nextPayout: z.object({ date: erpIsoDateSchema, period: erpMonthSchema }).nullable(),
  payslips: z
    .array(payslipSchema)
    .max(120)
    .refine((slips) => new Set(slips.map((slip) => slip.period)).size === slips.length, {
      message: 'Zduplikowany okres paska wypłaty',
    }),
  taxDocuments: z.array(taxDocumentSchema).max(50),
})
