import type { z } from 'zod'

import type {
  attentionItemSchema,
  attentionTimingSchema,
  attentionTypeSchema,
  myCenterDataSchema,
} from './schemas'

export type AttentionType = z.infer<typeof attentionTypeSchema>
export type AttentionTiming = z.infer<typeof attentionTimingSchema>
export type AttentionItem = z.infer<typeof attentionItemSchema>
export type MyCenterResponse = z.infer<typeof myCenterDataSchema>

/** Filtr listy: wszystkie sprawy albo jeden typ. */
export type AttentionFilter = 'all' | AttentionType

/** Ton etykiety czasu: termin dziś / po terminie, termin bliski, pozostałe. */
export type AttentionTimeTone = 'danger' | 'warning' | 'muted'

/** Wiersz listy z wyliczonymi wartościami (względem `asOf`). */
export interface AttentionRow extends AttentionItem {
  /** „DOC-2026-00191 · Cloudly Sp. z o.o. · 4 000,00 PLN”. */
  meta: string
  /** Etykieta kolumny „Kiedy”, np. „Dziś”, „2 godz. temu”. */
  timeLabel: string
  timeTone: AttentionTimeTone
  /** Data/czas dla `<time datetime>`. */
  timeValue: string
  /** Termin działania upływa w ciągu 2 dni (lub już minął). */
  urgent: boolean
}

export interface AttentionFilterOption {
  value: AttentionFilter
  label: string
  count: number
}

export interface MyCenterKpis {
  /** Wszystkie sprawy wymagające działania. */
  total: number
  /** Sprawy z terminem w ciągu 2 dni. */
  urgent: number
  /** Typy pilnych spraw w kolejności typów (do podpisu KPI). */
  urgentTypes: AttentionType[]
  /** Nieprzeczytane wzmianki. */
  newMentions: number
  /** Sprawy w zastępstwie. */
  substitutions: number
  /** Osoby (w bierniku), które zastępuje użytkownik – bez powtórzeń. */
  substitutedPeople: string[]
}
