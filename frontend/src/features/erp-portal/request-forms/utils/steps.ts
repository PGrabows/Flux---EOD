import type { ErpProcessStepData } from '../schemas'
import type { ErpProcessStep } from '../types'

/**
 * Pierwszy krok procesu – działanie pracownika, np. `createErpOwnStep('złożenie wniosku',
 * 'Złóż wniosek')` → „Ty — złożenie wniosku” / „po kliknięciu „Złóż wniosek””.
 */
export function createErpOwnStep(action: string, submitLabel: string): ErpProcessStep {
  return { title: `Ty — ${action}`, description: `po kliknięciu „${submitLabel}”` }
}

/** Krok osoby/działu: „Anna Kowalska — przełożony”; bez roli – sam aktor. */
export function formatErpStepTitle(actor: string, role?: string): string {
  return role ? `${actor} — ${role}` : actor
}

/**
 * Kroki panelu bocznego („Przebieg akceptacji”, „Jak oceniamy pomysły”, „Po zgłoszeniu”):
 * działanie pracownika (`own`) i kroki z serwera.
 */
export function toErpProcessSteps(
  own: { action: string; submitLabel: string },
  steps: readonly ErpProcessStepData[],
): ErpProcessStep[] {
  return [
    createErpOwnStep(own.action, own.submitLabel),
    ...steps.map((step) => ({
      title: formatErpStepTitle(step.actor, step.role),
      description: step.description,
    })),
  ]
}
