/*
 * Klasy kontrolek formularzy wniosków (Figma 138:908 – „Wniosek urlopowy”, „Zmiana danych
 * osobowych”, „IdeaBox”, „Alert BHP”): pole 40 px, promień 10 px, tekst 13 px, padding 13 px.
 * Pełne, statyczne nazwy klas – Tailwind musi je znaleźć w kodzie.
 */

/** Wspólna część pola: ramka, tło, typografia, fokus i stan błędu. */
const CONTROL_BASE_CLASS =
  'w-full min-w-0 rounded-(--eod-radius-sm) border border-eod-border bg-eod-surface text-[13px] leading-4 text-eod-foreground outline-none transition-colors placeholder:text-eod-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 disabled:cursor-not-allowed disabled:opacity-50 md:text-[13px] dark:bg-eod-surface dark:aria-invalid:ring-destructive/40'

/** Pole jednowierszowe (input, select, data). */
export const ERP_FORM_CONTROL_CLASS = `${CONTROL_BASE_CLASS} h-10 px-[13px]`

/** Pole wielowierszowe (Figma: 96 px; IdeaBox – 120 px przez `rows`). */
export const ERP_FORM_TEXTAREA_CLASS = `${CONTROL_BASE_CLASS} min-h-24 px-[13px] py-[11px] field-sizing-fixed resize-y`

/** Pole wyliczane („· auto”) – tylko do odczytu, przygaszone (Figma: tło #f8fafc). */
export const ERP_FORM_READONLY_CLASS =
  'flex h-10 w-full min-w-0 items-center truncate rounded-(--eod-radius-sm) border border-eod-border bg-eod-input px-[13px] text-[13px] leading-4 text-eod-muted-foreground'

/**
 * Natywny wskaźnik pickera daty (Chromium) – niewidoczny, rozciągnięty na całe pole: klik
 * w dowolnym miejscu otwiera picker, widoczna zostaje tylko ikona Lucide (Figma „Icon / calendar”).
 */
export const ERP_FORM_DATE_PICKER_CLASS =
  '[&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0'

/** Ikona w polu (chevron selecta, kalendarz) – 14 px, 13 px od prawej krawędzi. */
export const ERP_FORM_CONTROL_ICON_CLASS =
  'pointer-events-none absolute top-1/2 right-[13px] size-3.5 -translate-y-1/2 text-eod-muted-foreground'

/** Komunikat błędu pod polem. */
export const ERP_FORM_ERROR_CLASS =
  'text-xs leading-4 font-medium text-eod-status-rejected-foreground'

/**
 * Wiersze pól w karcie sekcji (Figma: odstęp 16 px w poziomie, 14 px między wierszami).
 * Na wąskich ekranach – jedna kolumna.
 */
export const ERP_FORM_ROW_CLASSES = {
  1: 'grid grid-cols-1 gap-3.5',
  2: 'grid grid-cols-1 gap-x-4 gap-y-3.5 md:grid-cols-2',
  3: 'grid grid-cols-1 gap-x-4 gap-y-3.5 md:grid-cols-3',
  4: 'grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2 md:grid-cols-4',
} as const

/** Tekst pomocniczy w panelu bocznym („Dobrze wiedzieć”, Figma: 12 px, wyszarzony). */
export const ERP_FORM_NOTE_CLASS = 'text-xs leading-[15px] text-eod-muted-foreground'
