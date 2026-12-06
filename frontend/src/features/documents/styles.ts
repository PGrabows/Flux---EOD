// Przyciski EOD są wspólne dla feature'ów – re-eksport dla istniejących importów.
export { EOD_OUTLINE_BUTTON_CLASS, EOD_PRIMARY_BUTTON_CLASS } from '@/shared/styles/eod'

/** Etykieta sekcji panelu filtrów (label/legend). */
export const EOD_FILTER_LABEL_CLASS = 'text-xs leading-4 font-semibold text-eod-foreground'

/** Pole tekstowe/liczbowe/daty w panelu filtrów (lewy padding dobiera komponent). */
export const EOD_FILTER_FIELD_CLASS =
  'h-10 rounded-(--eod-radius-sm) border-eod-border bg-eod-surface pr-[13px] text-[13px] leading-4 font-medium text-eod-foreground placeholder:font-normal placeholder:text-eod-muted-foreground md:text-[13px] dark:bg-eod-surface'

/** Komunikat błędu walidacji pod sekcją panelu filtrów. */
export const EOD_FILTER_ERROR_CLASS =
  'text-xs leading-4 font-medium text-eod-status-rejected-foreground'

/** Karta/panel w stylu EOD (Figma: biała, obramowanie, promień 16 px) – kopia z budżetów. */
export const DOCUMENT_CARD_CLASS =
  'rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface text-eod-foreground'

/** Link tekstowy w kolorze akcentu (okruszki, „Zobacz budżet →”) – kopia z budżetów. */
export const DOCUMENT_LINK_CLASS =
  'rounded-sm text-xs leading-4 font-semibold text-eod-primary-text outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50'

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
