import type { AttentionType } from './types'

/** Sprawa jest pilna, gdy termin działania upływa najpóźniej za tyle dni. */
export const URGENT_DAYS = 2

/** Kolejność typów w filtrach i podpisach (Figma). */
export const ATTENTION_TYPES: readonly AttentionType[] = [
  'approval',
  'decree',
  'mention',
  'completion',
  'payment-due',
  'update',
]

/** Etykieta plakietki typu w wierszu. */
export const ATTENTION_TYPE_LABELS: Record<AttentionType, string> = {
  approval: 'Akceptacja',
  decree: 'Dekretacja',
  mention: 'Wzmianka',
  completion: 'Do uzupełnienia',
  'payment-due': 'Termin płatności',
  update: 'Aktualizacja',
}

/** Etykieta chipa filtra (liczba mnoga). */
export const ATTENTION_FILTER_LABELS: Record<AttentionType, string> = {
  approval: 'Akceptacje',
  decree: 'Dekretacje',
  mention: 'Wzmianki',
  completion: 'Do uzupełnienia',
  'payment-due': 'Terminy płatności',
  update: 'Aktualizacje',
}

export const ALL_FILTER_LABEL = 'Wszystkie'

/** Krótka nazwa typu w podpisie KPI „Termin w ciągu 2 dni”, np. „dekretacja, uzupełnienie i płatność”. */
export const ATTENTION_TYPE_SHORT_LABELS: Record<AttentionType, string> = {
  approval: 'akceptacja',
  decree: 'dekretacja',
  mention: 'wzmianka',
  completion: 'uzupełnienie',
  'payment-due': 'płatność',
  update: 'aktualizacja',
}

export const URGENT_SECTION_TITLE = `Pilne — termin w ciągu ${URGENT_DAYS} dni`
export const OTHER_SECTION_TITLE = 'Pozostałe'
