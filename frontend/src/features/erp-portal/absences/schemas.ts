import { z } from 'zod'

import {
  ERP_DATE_RANGE_ERROR,
  erpAbsenceTypeSchema,
  erpIdSchema,
  erpIsoDateSchema,
  erpIsoDateTimeSchema,
  erpLeaveBalanceSchema,
  erpRequestStatusSchema,
  isErpDateRangeValid,
} from '../schemas'

const daysSchema = z.number().int().min(0).max(366)

/**
 * Nieobecność pracownika (zaplanowana albo historyczna – rozstrzyga `asOf`). Wynika
 * z wniosku urlopowego (kategoria „Urlop”) – ten sam okres, dni robocze i status.
 */
export const absenceSchema = z
  .object({
    id: erpIdSchema,
    type: erpAbsenceTypeSchema,
    from: erpIsoDateSchema,
    to: erpIsoDateSchema,
    /** Liczba dni roboczych wg kadr (serwer – uwzględnia święta i wymiar etatu). */
    workdays: z.number().int().min(1).max(366),
    status: erpRequestStatusSchema,
  })
  .refine(isErpDateRangeValid, ERP_DATE_RANGE_ERROR)

/** Dzień (lub kilka dni) ustawowo wolny, np. Boże Narodzenie 25–26 gru. */
export const absenceHolidaySchema = z
  .object({
    id: erpIdSchema,
    name: z.string().min(1).max(100),
    from: erpIsoDateSchema,
    to: erpIsoDateSchema,
  })
  .refine(isErpDateRangeValid, ERP_DATE_RANGE_ERROR)

export const absencesDataSchema = z.object({
  /** Chwila serwera – względem niej podział na zaplanowane i historię oraz „dziś” w kalendarzu. */
  asOf: erpIsoDateTimeSchema,
  /** Saldo urlopu (jak na Pulpicie) i limit urlopu na żądanie. */
  leave: erpLeaveBalanceSchema.extend({
    onDemand: z
      .object({ usedDays: daysSchema, limitDays: daysSchema })
      .refine((value) => value.usedDays <= value.limitDays, {
        message: 'Wykorzystano więcej niż limit',
        path: ['usedDays'],
      }),
  }),
  absences: z.array(absenceSchema).max(200),
  holidays: z.array(absenceHolidaySchema).max(100),
})
