import { z } from 'zod'

import {
  ERP_DATE_RANGE_ERROR,
  erpAbsenceTypeSchema,
  erpCountSchema,
  erpCurrencySchema,
  erpIdSchema,
  erpIsoDateSchema,
  erpIsoDateTimeSchema,
  erpLeaveBalanceSchema,
  erpMinorAmountSchema,
  erpMinutesSchema,
  erpMonthSchema,
  erpRequestCategorySchema,
  erpRequestNumberSchema,
  erpRequestStatusSchema,
  erpTitleSchema,
  erpWorkWeekSchema,
  isErpDateRangeValid,
} from '../schemas'

/** Ostatni wniosek użytkownika (karta „Ostatnie wnioski”). */
export const dashboardRequestSchema = z.object({
  id: erpIdSchema,
  number: erpRequestNumberSchema,
  title: erpTitleSchema,
  category: erpRequestCategorySchema,
  status: erpRequestStatusSchema,
  /** Data ostatniej zmiany. */
  updatedOn: erpIsoDateSchema,
})

/**
 * Nadchodząca nieobecność: urlop (`leave` – rodzaj, okres, dni robocze i status, jak
 * w zakładce „Nieobecności”) albo dzień ustawowo wolny (`public-holiday` – nazwa święta).
 */
export const dashboardAbsenceSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('leave'),
      id: erpIdSchema,
      type: erpAbsenceTypeSchema,
      from: erpIsoDateSchema,
      to: erpIsoDateSchema,
      workdays: z.number().int().min(1).max(366),
      status: erpRequestStatusSchema,
    })
    .refine(isErpDateRangeValid, ERP_DATE_RANGE_ERROR),
  z.object({
    kind: z.literal('public-holiday'),
    id: erpIdSchema,
    name: z.string().min(1).max(100),
    date: erpIsoDateSchema,
  }),
])

/** Aktualność (`announcement`) albo alert (`alert` – bursztynowy kafelek). */
export const dashboardNewsSchema = z.object({
  id: erpIdSchema,
  kind: z.enum(['announcement', 'alert']),
  title: erpTitleSchema,
  publishedAt: erpIsoDateTimeSchema,
  /** Nadawca, np. „HR” (dopisek w linii meta). */
  source: z.string().min(1).max(60).nullable().default(null),
})

export const dashboardDataSchema = z.object({
  /** Chwila serwera – względem niej data w powitaniu, „dziś” na wykresie i czas względny. */
  asOf: erpIsoDateTimeSchema,
  /** Saldo urlopu – to samo co w zakładce „Nieobecności”. */
  leave: erpLeaveBalanceSchema,
  /** Czas pracy w miesiącu – jak KPI „Przepracowano” w zakładce „Czas pracy”. */
  workTime: z.object({
    month: erpMonthSchema,
    workedMinutes: erpMinutesSchema,
    /** Wymiar od początku miesiąca do dziś („z 64 h wymiaru czasu pracy”). */
    normToDateMinutes: erpMinutesSchema,
  }),
  /**
   * Ostatnia wypłata – najnowszy pasek z `paidOn <= asOf` (jak w „Wynagrodzeniach”);
   * `null` – jeszcze nie było wypłaty.
   */
  lastPayout: z
    .object({
      period: erpMonthSchema,
      paidOn: erpIsoDateSchema,
      netMinor: erpMinorAmountSchema,
      currency: erpCurrencySchema,
    })
    .nullable(),
  /** Wnioski „w toku” (reguła: `ERP_PENDING_REQUEST_STATUSES`) – liczy serwer. */
  requestsInProgress: z.object({
    awaitingApproval: erpCountSchema,
    drafts: erpCountSchema,
  }),
  recentRequests: z.array(dashboardRequestSchema).max(20),
  workWeek: erpWorkWeekSchema,
  upcomingAbsences: z.array(dashboardAbsenceSchema).max(20),
  news: z.array(dashboardNewsSchema).max(20),
})
