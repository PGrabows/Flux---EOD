import { ERP_ABSENCE_TILE_TONES, ERP_PENDING_REQUEST_STATUSES } from '../constants'
import type { ErpRequestStatus } from '../schemas'
import type { ErpTone } from '../types'

/** Kolor kafelka nieobecności wg statusu (zakładka „Nieobecności”). */
export function getErpAbsenceTone(status: ErpRequestStatus): ErpTone {
  return ERP_ABSENCE_TILE_TONES[status]
}

/** Czy wniosek jest „w toku” (reguła: `ERP_PENDING_REQUEST_STATUSES`). */
export function isErpPendingRequest(status: ErpRequestStatus): boolean {
  return (ERP_PENDING_REQUEST_STATUSES as readonly ErpRequestStatus[]).includes(status)
}

/** Wnioski „w toku” z podziałem na KPI Pulpitu: do akceptacji i wersje robocze. */
export function countErpPendingRequests(statuses: readonly ErpRequestStatus[]): {
  awaitingApproval: number
  drafts: number
  total: number
} {
  const awaitingApproval = statuses.filter((status) => status === 'awaiting-approval').length
  const drafts = statuses.filter((status) => status === 'draft').length
  return { awaitingApproval, drafts, total: awaitingApproval + drafts }
}
