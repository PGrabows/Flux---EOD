import { format, isSameDay, parseISO } from 'date-fns'

import type { ErpWorkDay } from '../schemas'
import type { ErpWeekChartDay } from '../types'
import { formatErpWeekdayShort } from './format'

/** Etykieta słupka dnia świątecznego (Figma). */
export const ERP_HOLIDAY_NOTE = 'Święto'

/**
 * Dni ewidencji → dni wykresu tygodnia. Dzień bieżący wynika z `asOf` (chwili serwera),
 * nie z zegara przeglądarki – dane demo dają zawsze ten sam obraz.
 */
export function toWeekChartDays(days: readonly ErpWorkDay[], asOf: Date): ErpWeekChartDay[] {
  return [...days]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((day) => {
      const date = parseISO(day.date)
      return {
        date: format(date, 'yyyy-MM-dd'),
        label: formatErpWeekdayShort(date),
        minutes: day.workedMinutes,
        note: day.holiday ? ERP_HOLIDAY_NOTE : undefined,
        isToday: isSameDay(date, asOf),
      }
    })
}
