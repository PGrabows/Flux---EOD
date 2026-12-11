/**
 * Wspólne klasy przycisków w stylu EOD (Figma) – używane przez wiele feature'ów i widoków.
 * Prymitywy w `components/ui/` zostają nietknięte; styl nakładamy przez `class`.
 */

/**
 * Przycisk „outline” w stylu EOD (Filtry, Sortuj, Szczegóły, Spróbuj ponownie, Rok…).
 * Warianty `dark:` nadpisują `dark:bg-input/30` / `dark:border-input` z wariantu outline prymitywu.
 */
export const EOD_OUTLINE_BUTTON_CLASS =
  'h-auto gap-2 rounded-(--eod-radius-sm) border-eod-border bg-eod-surface px-4 py-[11px] text-[13px] leading-4 font-semibold text-eod-foreground hover:bg-eod-input hover:text-eod-foreground aria-expanded:bg-eod-input aria-expanded:text-eod-foreground dark:border-eod-border dark:bg-eod-surface dark:hover:bg-eod-input dark:aria-expanded:bg-eod-input'

/** Przycisk główny w stylu EOD (Dodaj dokument, Pokaż wyniki). */
export const EOD_PRIMARY_BUTTON_CLASS =
  'h-auto gap-2 rounded-(--eod-radius-sm) bg-eod-primary px-4 py-[11px] text-[13px] leading-4 font-semibold text-eod-primary-foreground hover:bg-eod-primary/90'

/** Karta/panel w stylu EOD (Figma: biała, obramowanie, promień 16 px). */
export const EOD_CARD_CLASS =
  'rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface text-eod-foreground'

/** Link tekstowy w kolorze akcentu (okruszki, „Zobacz wszystkie →”, „Zobacz budżet →”). */
export const EOD_LINK_CLASS =
  'rounded-sm text-xs leading-4 font-semibold text-eod-primary-text outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50'
