import type { z } from 'zod'

import type { ErpWorkTimeStatus } from '../schemas'
import type { ErpKpiItem, ErpLabeledValue, ErpTone, ErpWeekChartDay } from '../types'
import type { workTimeDataSchema, workTimeEntrySchema } from './schemas'

export type WorkTimeData = z.infer<typeof workTimeDataSchema>
export type WorkTimeEntry = z.infer<typeof workTimeEntrySchema>
export type WorkTimeEntryStatus = ErpWorkTimeStatus

/** Wiersz tabeli „Ewidencja” – teksty gotowe do wyświetlenia. */
export interface WorkTimeRow {
  /** Data ISO – klucz wiersza. */
  date: string
  /** „Cz 12 lis”. */
  dateLabel: string
  clockIn: string
  /** „16:30”, „w toku” albo „—”. */
  clockOut: string
  breakLabel: string
  workedLabel: string
  /** Etykieta statusu, np. „Zatwierdzony · +1 h”, „Święto Niepodległości”. */
  status: string
  /** Kolor plakietki – ze statusu dnia (święto – neutralny). */
  statusTone: ErpTone
  isToday: boolean
}

/** Wiersz statystyki w karcie „Rozliczenie miesiąca”. */
export type WorkTimeStat = ErpLabeledValue

/** Karta „Rozliczenie miesiąca”: suma, wymiar, pasek postępu i statystyki. */
export interface WorkTimeMonthSummary {
  workedMinutes: number
  normMinutes: number
  workedLabel: string
  normLabel: string
  /** Wypełnienie paska 0–100 (%). */
  progressPercent: number
  stats: WorkTimeStat[]
}

export interface WorkTimeViewModel {
  /** „Ewidencja – listopad 2026”. */
  timesheetTitle: string
  kpis: ErpKpiItem[]
  rows: WorkTimeRow[]
  week: { days: ErpWeekChartDay[]; normMinutes: number }
  monthSummary: WorkTimeMonthSummary
}
