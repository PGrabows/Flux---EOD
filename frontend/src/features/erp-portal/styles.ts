import type { ErpBadgeSize, ErpTone } from './types'

/*
 * Klasy wspólne widoków Portalu ERP. Pełne, statyczne nazwy klas – Tailwind musi je
 * znaleźć w kodzie źródłowym (nie składać nazw z fragmentów).
 */

/** Tło kafelka ikony (ikona zawsze w kolorze akcentu – Figma). */
export const ERP_TONE_TILE_CLASSES: Record<ErpTone, string> = {
  blue: 'bg-eod-primary-soft',
  violet: 'bg-eod-violet',
  green: 'bg-eod-status-approved',
  amber: 'bg-eod-status-in-approval',
  red: 'bg-eod-status-rejected',
  neutral: 'bg-eod-neutral',
}

/** Tło i tekst plakietki (statusy, chipy). */
export const ERP_TONE_BADGE_CLASSES: Record<ErpTone, string> = {
  blue: 'bg-eod-primary-soft text-eod-primary-text',
  violet: 'bg-eod-violet text-eod-violet-foreground',
  green: 'bg-eod-status-approved text-eod-status-approved-foreground',
  amber: 'bg-eod-status-in-approval text-eod-status-in-approval-foreground',
  red: 'bg-eod-status-rejected text-eod-status-rejected-foreground',
  neutral: 'bg-eod-neutral text-eod-neutral-foreground',
}

/** Rozmiary plakietki: `sm` (11 px, py 4) i `md` (12 px, py 5). */
export const ERP_BADGE_SIZE_CLASSES: Record<ErpBadgeSize, string> = {
  sm: 'px-2.5 py-1 text-[11px] leading-[13px]',
  md: 'px-2.5 py-[5px] text-xs leading-[15px]',
}

/** Kontener strony portalu – poziome marginesy jak w nagłówku (120 px na xl). */
export const ERP_PAGE_CLASS = 'flex flex-1 flex-col gap-6 px-4 pt-8 pb-10 md:px-8 xl:px-[120px]'

/** Siatka KPI: 1 → 2 → 4 kolumny. */
export const ERP_KPI_GRID_CLASS = 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'

/**
 * Dwie kolumny widżetów (Figma: lewa elastyczna ~792 px, prawa 384 px, odstęp 24 px);
 * poniżej `lg` – jedna kolumna.
 */
export const ERP_TWO_COLUMN_CLASS =
  'grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_384px]'

/** Siatka kart (katalog „Nowy wniosek”, Figma: 3 × 389 px, odstęp 16 px): 1 → 2 → 3 kolumny. */
export const ERP_CARD_GRID_CLASS = 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'

/** Kolumna kart w siatce dwukolumnowej. */
export const ERP_COLUMN_CLASS = 'flex min-w-0 flex-col gap-6'

/** Tytuł karty sekcji (Figma: 14 px semibold). */
export const ERP_CARD_TITLE_CLASS = 'text-sm leading-[17px] font-semibold text-eod-foreground'

/** Duża wartość podsumowania w karcie („21 h 30 min”) i dopisek („z 32 h”). */
export const ERP_SUMMARY_VALUE_CLASS =
  'text-[22px] leading-[27px] font-semibold text-eod-foreground tabular-nums'
export const ERP_SUMMARY_CAPTION_CLASS = 'text-xs leading-[15px] text-eod-muted-foreground'

/** Komunikat pustej listy w karcie. */
export const ERP_EMPTY_TEXT_CLASS = 'text-[13px] leading-4 text-eod-muted-foreground'
