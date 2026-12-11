import type { ErpFormOption, ErpProcessStep } from '../types'
import { toErpProcessSteps } from '../utils/steps'
import type { IdeaBoxAuthorship, IdeaBoxFormContext, IdeaBoxFormOutput } from './schemas'

export const IDEABOX_SUBMIT_LABEL = 'Wyślij pomysł'

/** „Autor zgłoszenia”: „Imiennie – Jan Kowalski” / „Anonimowo”. */
export function toIdeaBoxAuthorshipOptions(
  context: Pick<IdeaBoxFormContext, 'author'>,
): (ErpFormOption & { value: IdeaBoxAuthorship })[] {
  return [
    { value: 'named', label: `Imiennie – ${context.author.name}` },
    { value: 'anonymous', label: 'Anonimowo' },
  ]
}

/**
 * „Jak oceniamy pomysły”: Ty (zgłoszenie) → koordynator → komisja. Zgłoszenie anonimowe nie
 * zmienia kroków (decyzja – docs/ERP_PORTAL_OPEN_QUESTIONS.md).
 */
export function toIdeaBoxEvaluationSteps(
  context: Pick<IdeaBoxFormContext, 'evaluationSteps'>,
): ErpProcessStep[] {
  return toErpProcessSteps(
    { action: 'zgłoszenie pomysłu', submitLabel: IDEABOX_SUBMIT_LABEL },
    context.evaluationSteps,
  )
}

/**
 * Dane wysyłki: wartości po walidacji + `authorId` – przy zgłoszeniu anonimowym `null`
 * (klient nie wysyła tożsamości w treści; serwer i tak zna nadawcę z sesji).
 */
export function toIdeaBoxPayloadValues(
  values: IdeaBoxFormOutput,
  context: Pick<IdeaBoxFormContext, 'author'> | undefined,
) {
  return {
    ...values,
    authorId: values.authorship === 'named' ? (context?.author.id ?? null) : null,
  }
}
