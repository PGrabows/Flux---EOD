import { z } from 'zod'

import { ERP_REQUEST_FORM_TYPES } from './request-form-types'

/*
 * Wspólne fragmenty schematów danych Portalu ERP. Schematy konkretnych widoków leżą w
 * podfolderach (`dashboard/schemas.ts`, `requests/schemas.ts`…) i składają się z tych klocków.
 * Dane demo traktujemy jak odpowiedź serwera – niezaufane, walidowane przed użyciem.
 */

/* ── Proste wartości ── */

/** Identyfikator rekordu z serwera. */
export const erpIdSchema = z.string().min(1).max(64)

/** Tytuł/nazwa wyświetlana (wniosek, aktualność, dokument). */
export const erpTitleSchema = z.string().min(1).max(200)

/** Licznik (liczba wniosków, dni…) – nieujemny, w rozsądnym zakresie. */
export const erpCountSchema = z.number().int().min(0).max(10_000)

/** Rok kalendarzowy. */
export const erpYearSchema = z.number().int().min(2000).max(2100)

/** Numer telefonu: cyfry i spacje, opcjonalny prefiks „+”, np. „+48 600 123 456”. */
export const erpPhoneSchema = z.string().regex(/^\+?[\d ]{7,20}$/)

/** Data kalendarzowa `yyyy-MM-dd`. */
export const erpIsoDateSchema = z.iso.date()

/**
 * Data z godziną w czasie lokalnym użytkownika, np. `2026-11-12T14:30:00`. Odrzuca `Z`
 * i przesunięcie strefy – kontrakt API to czas lokalny zakładu (inaczej `parseISO` po cichu
 * przesunąłby godziny w przeglądarce w innej strefie).
 */
export const erpIsoDateTimeSchema = z.iso
  .datetime({ local: true })
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/, {
    message: 'Oczekiwano czasu lokalnego bez strefy',
  })

/** Miesiąc rozliczeniowy `yyyy-MM`. */
export const erpMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)

/** Czas pracy w minutach (górna granica chroni przed absurdalnymi wartościami). */
export const erpMinutesSchema = z
  .number()
  .int()
  .min(0)
  .max(60 * 24 * 31)

/**
 * Kwota w groszach (liczba całkowita) – jeden kontrakt kwot w całym portalu, bez błędów
 * zaokrągleń przy sumowaniu; na złote zamienia dopiero formatowanie (`formatErpCurrency`).
 * Może być ujemna (np. netto paska z korektą); ograniczenia znaku – w schematach widoków.
 * Zakres: ±1 mld zł.
 */
export const erpMinorAmountSchema = z.number().int().min(-100_000_000_000).max(100_000_000_000)

export const erpCurrencySchema = z
  .string()
  .regex(/^[A-Z]{3}$/)
  .default('PLN')

/**
 * Warunek zakresu dat `from`–`to` (włącznie): `to` nie może poprzedzać `from`. Daty
 * `yyyy-MM-dd` – porównanie tekstowe jest chronologiczne. Użycie:
 * `schema.refine(isErpDateRangeValid, ERP_DATE_RANGE_ERROR)`.
 */
export function isErpDateRangeValid(value: { from: string; to: string }): boolean {
  return value.from <= value.to
}

export const ERP_DATE_RANGE_ERROR = {
  message: 'Data końca przed datą początku',
  path: ['to'],
}

/**
 * Dzień (lub kilka dni) ustawowo wolny, np. Boże Narodzenie 25–26 gru. Wspólne dane demo:
 * `mocks/holidays.json` (Nieobecności – kalendarz, formularz urlopu – liczba dni roboczych).
 */
export const erpHolidaySchema = z
  .object({
    id: erpIdSchema,
    name: z.string().min(1).max(100),
    from: erpIsoDateSchema,
    to: erpIsoDateSchema,
  })
  .refine(isErpDateRangeValid, ERP_DATE_RANGE_ERROR)

/* ── Wnioski ── */

/** Status wniosku/nieobecności (etykiety: `ERP_REQUEST_STATUS_LABELS`). */
export const erpRequestStatusSchema = z.enum([
  'draft',
  'awaiting-approval',
  'in-progress',
  'approved',
  'rejected',
])

/** Kategoria wniosku – filtr listy (etykiety: `ERP_REQUEST_CATEGORY_LABELS`). */
export const erpRequestCategorySchema = z.enum(['leave', 'personal-data', 'hr', 'bhp', 'ideabox'])

/** Rodzaj formularza wniosku (segment `:type` trasy `erp-request-form`). */
export const erpRequestFormTypeSchema = z.enum(ERP_REQUEST_FORM_TYPES)

/** Numer wniosku, np. `WNI-2026-00412`, `IDEA-2026-00019`. */
export const erpRequestNumberSchema = z.string().regex(/^[A-Z]{2,5}-\d{4}-\d{5}$/)

/* ── Nieobecności ── */

/** Rodzaj nieobecności (etykiety: `ERP_ABSENCE_TYPE_LABELS`). */
export const erpAbsenceTypeSchema = z.enum([
  'annual',
  'on-demand',
  'occasional',
  'childcare',
  'unpaid',
  'sick',
])

const erpDaysSchema = z.number().int().min(0).max(366)

/**
 * Saldo urlopu wypoczynkowego w roku `year` (liczone przez kadry, nie przez klienta).
 * `usedDays` obejmuje też urlop na żądanie (jest częścią urlopu wypoczynkowego).
 */
export const erpLeaveBalanceSchema = z.object({
  year: erpYearSchema,
  entitlementDays: erpDaysSchema,
  availableDays: erpDaysSchema,
  usedDays: erpDaysSchema,
})

/* ── Czas pracy ── */

/** Status dnia ewidencji czasu pracy (etykiety: `WORK_TIME_STATUS_LABELS`). */
export const erpWorkTimeStatusSchema = z.enum([
  'in-progress',
  'awaiting-approval',
  'approved',
  'rejected',
])

/**
 * Dzień ewidencji czasu pracy (wykres tygodnia na Pulpicie i w „Czasie pracy”).
 * `workedMinutes: null` – brak danych (dzień przyszły, wolny); `0` – dzień bez pracy;
 * `holiday` – nazwa święta.
 */
export const erpWorkDaySchema = z.object({
  date: erpIsoDateSchema,
  workedMinutes: erpMinutesSchema.nullable(),
  holiday: z.string().min(1).max(100).nullable().default(null),
})

/** Tydzień pracy: dni (Pn–Pt) i wymiar tygodnia w minutach. */
export const erpWorkWeekSchema = z.object({
  normMinutes: erpMinutesSchema,
  days: z
    .array(erpWorkDaySchema)
    .min(1)
    .max(7)
    .refine((days) => new Set(days.map((day) => day.date)).size === days.length, {
      message: 'Zduplikowany dzień tygodnia',
    }),
})

/* ── Moje dane ── */

/** Status kontaktu awaryjnego: potwierdzony albo wymagający aktualizacji. */
export const erpContactStatusSchema = z.enum(['current', 'outdated'])

export type ErpRequestStatus = z.infer<typeof erpRequestStatusSchema>
export type ErpRequestCategory = z.infer<typeof erpRequestCategorySchema>
export type ErpAbsenceType = z.infer<typeof erpAbsenceTypeSchema>
export type ErpLeaveBalance = z.infer<typeof erpLeaveBalanceSchema>
export type ErpHoliday = z.infer<typeof erpHolidaySchema>
export type ErpWorkTimeStatus = z.infer<typeof erpWorkTimeStatusSchema>
export type ErpContactStatus = z.infer<typeof erpContactStatusSchema>
export type ErpWorkDay = z.infer<typeof erpWorkDaySchema>
export type ErpWorkWeek = z.infer<typeof erpWorkWeekSchema>
