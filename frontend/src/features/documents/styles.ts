/** Etykieta sekcji panelu filtrów (label/legend). */
export const EOD_FILTER_LABEL_CLASS = 'text-xs leading-4 font-semibold text-eod-foreground'

/** Pole tekstowe/liczbowe/daty w panelu filtrów (lewy padding dobiera komponent). */
export const EOD_FILTER_FIELD_CLASS =
  'h-10 rounded-(--eod-radius-sm) border-eod-border bg-eod-surface pr-[13px] text-[13px] leading-4 font-medium text-eod-foreground placeholder:font-normal placeholder:text-eod-muted-foreground md:text-[13px] dark:bg-eod-surface'

/** Komunikat błędu walidacji pod sekcją panelu filtrów. */
export const EOD_FILTER_ERROR_CLASS =
  'text-xs leading-4 font-medium text-eod-status-rejected-foreground'

/** Etykieta pola w panelach szczegółów (Figma: 11 px, medium). */
export const DOCUMENT_FIELD_LABEL_CLASS =
  'text-[11px] leading-[13px] font-medium text-eod-muted-foreground'

/** Wartość pola w panelach szczegółów (Figma: 13 px, semibold). */
export const DOCUMENT_FIELD_VALUE_CLASS =
  'text-[13px] leading-4 font-semibold break-words text-eod-foreground'

/** Pozioma linia oddzielająca sekcje panelu. */
export const DOCUMENT_DIVIDER_CLASS = 'h-px w-full bg-eod-border'

/** Komunikat pustego stanu w panelu zakładki. */
export const DOCUMENT_EMPTY_CLASS = 'text-[13px] leading-4 text-eod-muted-foreground'

/**
 * Natywny wskaźnik pickera daty (Chromium) – niewidoczny, ale rozciągnięty na całe pole:
 * klik w dowolne miejsce otwiera picker, a widoczna pozostaje tylko ikona lucide.
 */
export const DATE_PICKER_INDICATOR_CLASS =
  '[&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0'

/* Formularz „Dodaj dokument” (Figma: pole 40 px, promień 10 px, tekst 13 px) */

/** Pole tekstowe formularza. */
export const DOCUMENT_FORM_INPUT_CLASS = `${EOD_FILTER_FIELD_CLASS} pl-[13px]`

/** Pole wyliczane („· auto”) – tylko do odczytu, przygaszone. */
export const DOCUMENT_FORM_READONLY_CLASS =
  'bg-eod-input text-eod-muted-foreground dark:bg-eod-input'

/** Pole wielowierszowe formularza (Figma: 96 px). */
export const DOCUMENT_FORM_TEXTAREA_CLASS =
  'min-h-24 rounded-(--eod-radius-sm) border-eod-border bg-eod-surface px-[13px] py-3 text-[13px] leading-5 text-eod-foreground placeholder:text-eod-muted-foreground md:text-[13px] dark:bg-eod-surface'

/** Tytuł karty sekcji – fokusowalny programowo po zmianie kroku. */
export const DOCUMENT_FORM_CARD_TITLE_CLASS =
  'rounded-sm text-sm leading-[17px] font-semibold text-eod-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

/** Licznik/opis po prawej stronie nagłówka karty („2 wymagane”, „Krok 1 z 4”). */
export const DOCUMENT_FORM_CARD_META_CLASS =
  'text-xs leading-[15px] font-medium text-eod-muted-foreground'
