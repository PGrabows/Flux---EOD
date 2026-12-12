import { formatErpDays } from '../../utils/format'
import { countErpWorkdays } from '../../utils/workdays'
import type { ErpFormOption, ErpProcessStep } from '../types'
import { toErpFormOptions } from '../utils/options'
import { toErpProcessSteps } from '../utils/steps'
import {
  isLeaveBalanceType,
  type LeaveFormContext,
  type LeaveFormEmployee,
  type LeaveFormValues,
} from './schemas'

export const LEAVE_SUBMIT_LABEL = 'Złóż wniosek'

/** Minus typograficzny (U+2212) – jak w kwotach portalu. */
const MINUS = '−'

/** „Piotr Nowak, Finanse”. */
export function formatLeaveEmployee(employee: LeaveFormEmployee): string {
  return `${employee.label}, ${employee.department}`
}

export function toLeaveTypeOptions(context: Pick<LeaveFormContext, 'leaveTypes'>): ErpFormOption[] {
  return toErpFormOptions(context.leaveTypes)
}

export function toSubstituteOptions(
  context: Pick<LeaveFormContext, 'substitutes'>,
): ErpFormOption[] {
  return context.substitutes.map((employee) => ({
    value: employee.id,
    label: formatLeaveEmployee(employee),
  }))
}

/** „Przebieg akceptacji”: Ty (złożenie) → przełożony → kadry (z danych serwera). */
export function toLeaveApprovalSteps(
  context: Pick<LeaveFormContext, 'approvalSteps'>,
): ErpProcessStep[] {
  return toErpProcessSteps(
    { action: 'złożenie wniosku', submitLabel: LEAVE_SUBMIT_LABEL },
    context.approvalSteps,
  )
}

/** Liczba dni roboczych okresu (podgląd „· auto”); niepełny/niepoprawny zakres → `null`. */
export function getLeaveWorkdays(
  values: Pick<LeaveFormValues, 'startDate' | 'endDate'>,
  holidays: LeaveFormContext['holidays'],
): number | null {
  const { startDate = '', endDate = '' } = values
  return countErpWorkdays(startDate, endDate, holidays)
}

export interface LeaveBalanceSummary {
  year: number
  available: string
  /** „−5 dni”; rodzaj spoza salda – „nie dotyczy”; brak dat – „0 dni”. */
  request: string
  remaining: string
  /** Wniosek przekracza saldo (wynik na czerwono). */
  exceeded: boolean
}

/** Panel „Saldo urlopu”: dostępne, ten wniosek, pozostanie po akceptacji. */
export function getLeaveBalanceSummary(
  balance: LeaveFormContext['balance'],
  leaveType: string,
  workdays: number | null,
): LeaveBalanceSummary {
  const deducts = isLeaveBalanceType(leaveType)
  const requested = deducts ? (workdays ?? 0) : 0
  const remaining = balance.availableDays - requested
  return {
    year: balance.year,
    available: formatErpDays(balance.availableDays),
    request: deducts
      ? requested > 0
        ? `${MINUS}${formatErpDays(requested)}`
        : formatErpDays(0)
      : 'nie dotyczy',
    remaining:
      remaining < 0 ? `${MINUS}${formatErpDays(Math.abs(remaining))}` : formatErpDays(remaining),
    exceeded: remaining < 0,
  }
}
