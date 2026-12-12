// Publiczne API zakładki „Nieobecności” Portalu ERP.
export { erpAbsencesQueryKey, fetchErpAbsences, useErpAbsencesQuery } from './api'
export { default as AbsenceCalendar } from './components/AbsenceCalendar.vue'
export type {
  Absence,
  AbsenceCalendarDay,
  AbsenceCalendarMonth,
  AbsenceHoliday,
  AbsencesData,
  AbsencesViewModel,
} from './types'
export {
  buildAbsenceCalendar,
  formatCalendarTitle,
  shiftCalendarMonth,
  toAbsencesViewModel,
} from './utils'
