// Publiczne API feature'a Portalu ERP: nagłówek (layout) i wspólne komponenty widoków.
// Dane widoków – z podmodułów, np. `@/features/erp-portal/dashboard`.
export { default as ErpPortalHeader } from './components/ErpPortalHeader.vue'
export * from './components/ui'
export { useErpNavCounters } from './composables/useErpNavCounters'
export { useErpRouteAccess } from './composables/useErpRouteAccess'
export {
  ERP_ABSENCE_STATUS_TONES,
  ERP_ABSENCE_TYPE_LABELS,
  ERP_CONTACT_STATUS_TONES,
  ERP_PENDING_REQUEST_STATUSES,
  ERP_REQUEST_CATEGORY_LABELS,
  ERP_REQUEST_CATEGORY_TONES,
  ERP_REQUEST_FORM_ROUTES,
  ERP_REQUEST_STATUS_LABELS,
  ERP_REQUEST_STATUS_TONES,
  ERP_WORK_TIME_STATUS_TONES,
} from './constants'
export { erpQueryKey, type ErpQueryView } from './query'
export * from './styles'
export type {
  ErpBadgeSize,
  ErpKpiItem,
  ErpLabeledValue,
  ErpListEntry,
  ErpPortalUser,
  ErpRequestFormType,
  ErpTone,
  ErpWeekChartDay,
} from './types'
export * from './utils/format'
export { countErpPendingRequests, getErpAbsenceTone, isErpPendingRequest } from './utils/status'
export { toWeekChartDays } from './utils/workWeek'
