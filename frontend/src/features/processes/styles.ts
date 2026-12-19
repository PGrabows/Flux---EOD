/** Tytuł karty szczegółów procesu (Figma: 14 px, semibold). */
export const PROCESS_CARD_TITLE_CLASS = 'text-sm leading-[18px] font-semibold text-eod-foreground'

/** Podtytuł karty (Figma: 12 px, muted). */
export const PROCESS_CARD_SUBTITLE_CLASS = 'text-xs leading-4 text-eod-muted-foreground'

/**
 * Plakietka (Figma: px 10, py 4, 11 px semibold, pełne zaokrąglenie). Długi tekst
 * zawija się zamiast być ucinany (Badge domyślnie ma `whitespace-nowrap overflow-hidden`).
 */
export const PROCESS_PILL_CLASS =
  'h-auto max-w-full shrink rounded-full px-2.5 py-1 text-left text-[11px] leading-[14px] font-semibold whitespace-normal'

/** Tony plakietek – pełne, statyczne nazwy klas (Tailwind musi je znaleźć w kodzie). */
export const PROCESS_PILL_TONE_CLASSES = {
  brand: 'bg-eod-primary-soft text-eod-primary-text',
  neutral: 'bg-eod-neutral text-eod-neutral-foreground',
  warning: 'bg-eod-status-in-approval text-eod-status-in-approval-foreground',
} as const
