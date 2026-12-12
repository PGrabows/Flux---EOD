import type { z } from 'zod'

import type { ErpKpiItem, ErpListEntry, ErpWeekChartDay } from '../types'
import type {
  dashboardAbsenceSchema,
  dashboardDataSchema,
  dashboardNewsSchema,
  dashboardRequestSchema,
} from './schemas'

export type DashboardData = z.infer<typeof dashboardDataSchema>
export type DashboardRequest = z.infer<typeof dashboardRequestSchema>
export type DashboardAbsence = z.infer<typeof dashboardAbsenceSchema>
export type DashboardNews = z.infer<typeof dashboardNewsSchema>

/** Dane Pulpitu przygotowane do wyświetlenia (teksty sformatowane, warianty kolorów). */
export interface DashboardViewModel {
  /** „Czwartek, 12 listopada 2026”. */
  dateLabel: string
  kpis: ErpKpiItem[]
  recentRequests: ErpListEntry[]
  week: { days: ErpWeekChartDay[]; normMinutes: number }
  upcomingAbsences: ErpListEntry[]
  news: ErpListEntry[]
}
