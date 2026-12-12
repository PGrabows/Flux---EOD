import type { ErpFormOption, ErpProcessStep } from '../types'
import { toErpProcessSteps } from '../utils/steps'
import {
  BHP_INJURED_ANSWERS,
  BHP_ONGOING_ANSWERS,
  BHP_PRIORITIES,
  type BhpAlertFormContext,
  type BhpAlertFormOutput,
  type BhpPriority,
  type BhpPriorityInfo,
} from './schemas'

export const BHP_SUBMIT_LABEL = 'Wyślij alert'

export const BHP_PRIORITY_LABELS: Record<BhpPriority, string> = {
  low: 'Niski',
  medium: 'Średni',
  high: 'Wysoki',
  critical: 'Krytyczny',
}

/**
 * Kolor kropki priorytetu (Figma: zielony, bursztynowy, pomarańczowy, czerwony). Brak tokenu
 * pomarańczowego (#c2410c) – „Wysoki” ma jaśniejszy bursztyn `--eod-chart-warning`.
 */
export const BHP_PRIORITY_DOT_CLASSES: Record<BhpPriority, string> = {
  low: 'bg-eod-status-approved-foreground',
  medium: 'bg-eod-status-in-approval-foreground',
  high: 'bg-eod-chart-warning',
  critical: 'bg-eod-status-rejected-foreground',
}

const ONGOING_LABELS: Record<(typeof BHP_ONGOING_ANSWERS)[number], string> = {
  yes: 'Tak, nadal występuje',
  no: 'Nie, zagrożenie usunięto',
  unknown: 'Nie wiem',
}

const INJURED_LABELS: Record<(typeof BHP_INJURED_ANSWERS)[number], string> = {
  no: 'Nie, brak poszkodowanych',
  yes: 'Tak, są poszkodowani',
  unknown: 'Nie wiem',
}

export const BHP_ONGOING_OPTIONS: ErpFormOption[] = BHP_ONGOING_ANSWERS.map((value) => ({
  value,
  label: ONGOING_LABELS[value],
}))

export const BHP_INJURED_OPTIONS: ErpFormOption[] = BHP_INJURED_ANSWERS.map((value) => ({
  value,
  label: INJURED_LABELS[value],
}))

export function isBhpPriority(value: string): value is BhpPriority {
  return (BHP_PRIORITIES as readonly string[]).includes(value)
}

export interface BhpPriorityOption extends BhpPriorityInfo {
  value: BhpPriority
  label: string
  dotClass: string
}

/** Karty priorytetu i wiersze „Czas reakcji wg priorytetu” (od najniższego). */
export function toBhpPriorityOptions(
  context: Pick<BhpAlertFormContext, 'priorities'>,
): BhpPriorityOption[] {
  return BHP_PRIORITIES.map((value) => ({
    value,
    label: BHP_PRIORITY_LABELS[value],
    dotClass: BHP_PRIORITY_DOT_CLASSES[value],
    ...context.priorities[value],
  }))
}

/** Osoby do chipów: zgłaszający („Jan Kowalski (zgłaszający)”, bez „×”) i pracownicy. */
export function toBhpPeopleOptions(
  context: Pick<BhpAlertFormContext, 'people' | 'reporter'>,
): ErpFormOption[] {
  return [
    { value: context.reporter.id, label: `${context.reporter.name} (zgłaszający)` },
    ...context.people
      .filter((person) => person.id !== context.reporter.id)
      .map((person) => ({ value: person.id, label: person.label })),
  ]
}

/** „Po zgłoszeniu”: Ty (zgłoszenie alertu) → inspektor BHP → działania naprawcze. */
export function toBhpProcessSteps(
  context: Pick<BhpAlertFormContext, 'processSteps'>,
): ErpProcessStep[] {
  return toErpProcessSteps(
    { action: 'zgłoszenie alertu', submitLabel: BHP_SUBMIT_LABEL },
    context.processSteps,
  )
}

/**
 * Wyróżnienie komunikatu 112: priorytet „Krytyczny” albo ktoś poszkodowany. Wtedy panel
 * alarmowy jest wyróżniony, a pod polem, które to wywołało, pojawia się przypomnienie.
 */
export function isBhpEmergency(values: { priority?: string; injured?: string }): boolean {
  return values.priority === 'critical' || values.injured === 'yes'
}

/** Dane wysyłki: wartości bez plików + chwila zdarzenia (czas lokalny bez strefy). */
export function toBhpAlertPayload(values: BhpAlertFormOutput) {
  const { attachments, ...rest } = values
  return {
    values: { ...rest, observedAt: `${values.date}T${values.time}:00` },
    files: attachments,
  }
}
