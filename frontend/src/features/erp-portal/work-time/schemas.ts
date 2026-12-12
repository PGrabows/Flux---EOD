import { z } from 'zod'

import {
  erpCountSchema,
  erpIsoDateSchema,
  erpIsoDateTimeSchema,
  erpMinutesSchema,
  erpMonthSchema,
  erpWorkTimeStatusSchema,
  erpWorkWeekSchema,
} from '../schemas'

/** Godzina zegarowa `HH:mm` (wejście/wyjście). */
export const workTimeClockSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)

/** Minuty w obrębie doby (przerwa, czas pracy dnia, nadgodziny dnia). */
const dayMinutesSchema = z
  .number()
  .int()
  .min(0)
  .max(24 * 60)

/**
 * Dzień ewidencji: dzień pracy (`work`; `clockOut: null` – dzień w toku) albo dzień ustawowo
 * wolny (`holiday` – w tabeli myślniki i nazwa święta jako status).
 */
export const workTimeEntrySchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('work'),
    date: erpIsoDateSchema,
    clockIn: workTimeClockSchema,
    clockOut: workTimeClockSchema.nullable(),
    breakMinutes: dayMinutesSchema,
    workedMinutes: dayMinutesSchema,
    /** Nadgodziny dnia (dopisek „· +1 h” przy statusie). */
    overtimeMinutes: dayMinutesSchema.default(0),
    status: erpWorkTimeStatusSchema,
  }),
  z.object({
    kind: z.literal('holiday'),
    date: erpIsoDateSchema,
    name: z.string().min(1).max(100),
  }),
])

export const workTimeDataSchema = z.object({
  /** Chwila serwera – „dziś” w tabeli i na wykresie tygodnia. */
  asOf: erpIsoDateTimeSchema,
  /** Miesiąc rozliczeniowy ewidencji. */
  month: erpMonthSchema,
  /**
   * Rozliczenie miesiąca wyliczone przez serwer (źródło prawdy – nie sumujemy wierszy tabeli,
   * bo korekty i nieobecności mogą zmieniać wynik).
   */
  summary: z.object({
    workedMinutes: erpMinutesSchema,
    /** Wymiar całego miesiąca. */
    normMinutes: erpMinutesSchema,
    /** Wymiar od początku miesiąca do dziś. */
    normToDateMinutes: erpMinutesSchema,
    /** Dni robocze do końca miesiąca (bez dziś). */
    remainingWorkdays: z.number().int().min(0).max(31),
    /** Wnioski o korektę oczekujące na rozpatrzenie. */
    pendingCorrections: erpCountSchema,
  }),
  timesheet: z
    .array(workTimeEntrySchema)
    .max(31)
    .refine((days) => new Set(days.map((day) => day.date)).size === days.length, {
      message: 'Zduplikowany dzień ewidencji',
    }),
  workWeek: erpWorkWeekSchema,
})
