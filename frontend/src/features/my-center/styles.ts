import type { AttentionTimeTone, AttentionType } from './types'

/** Karta w stylu EOD (Figma: biała, obramowanie, promień 16 px). */
export const MY_CENTER_CARD_CLASS =
  'rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface text-eod-foreground'

/**
 * Przycisk outline z Figmy „Moje centrum” – wysokość 36 px i poziomy padding 14 px
 * (nadpisuje wymiary wspólnego `EOD_OUTLINE_BUTTON_CLASS`).
 */
export const MY_CENTER_BUTTON_SIZE_CLASS = 'h-9 px-3.5 py-0'

/**
 * Tło (plakietka i kafelek ikony) oraz kolor tekstu dla typów spraw.
 * Pełne, statyczne nazwy klas – Tailwind musi je znaleźć w kodzie źródłowym.
 */
export const ATTENTION_TYPE_TINT_CLASSES: Record<AttentionType, string> = {
  approval: 'bg-eod-primary-soft',
  decree: 'bg-eod-violet',
  mention: 'bg-eod-status-in-approval',
  completion: 'bg-eod-status-rejected',
  'payment-due': 'bg-eod-status-completed',
  update: 'bg-eod-status-draft',
}

export const ATTENTION_TYPE_TEXT_CLASSES: Record<AttentionType, string> = {
  approval: 'text-eod-primary-text',
  decree: 'text-eod-violet-foreground',
  mention: 'text-eod-status-in-approval-foreground',
  completion: 'text-eod-status-rejected-foreground',
  'payment-due': 'text-eod-status-completed-foreground',
  update: 'text-eod-status-draft-foreground',
}

/** Kolumna „Kiedy”: dziś/po terminie – czerwony, bliski termin – bursztynowy. */
export const ATTENTION_TIME_TONE_CLASSES: Record<AttentionTimeTone, string> = {
  danger: 'font-semibold text-eod-status-rejected-foreground',
  warning: 'font-semibold text-eod-status-in-approval-foreground',
  muted: 'font-medium text-eod-muted-foreground',
}
