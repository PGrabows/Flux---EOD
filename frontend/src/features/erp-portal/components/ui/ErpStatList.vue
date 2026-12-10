<script setup lang="ts">
import type { ErpLabeledValue } from '../../types'

/**
 * Wiersze „etykieta … wartość” wyrównane do krawędzi karty (`<dl>`, odstęp 14 px).
 * Warianty (Figma): `summary` – 12 px, wartość pogrubiona („Rozliczenie miesiąca”);
 * `breakdown` – 13 px, kwoty bez zawijania („Skład wynagrodzenia”), `muted` – cały wiersz
 * wyszarzony (potrącenia).
 */
withDefaults(
  defineProps<{
    items: readonly ErpLabeledValue[]
    variant?: 'summary' | 'breakdown'
    muted?: boolean
  }>(),
  { variant: 'summary', muted: false },
)

// Pełne, statyczne nazwy klas – Tailwind musi je znaleźć w kodzie.
const LIST_CLASSES = {
  summary: 'flex flex-col gap-3.5 text-xs leading-[15px]',
  breakdown: 'flex flex-col gap-3.5',
} as const
const ROW_CLASSES = {
  summary: 'flex justify-between gap-3',
  breakdown: 'flex items-center justify-between gap-3 text-[13px] leading-4',
} as const
const LABEL_CLASSES = {
  summary: 'text-eod-muted-foreground',
  breakdown: 'min-w-0 text-eod-muted-foreground',
} as const
const VALUE_CLASSES = {
  summary: 'font-semibold text-eod-foreground tabular-nums',
  breakdown: 'shrink-0 font-medium whitespace-nowrap tabular-nums text-eod-foreground',
} as const
</script>

<template>
  <dl :class="LIST_CLASSES[variant]" data-testid="erp-stat-list">
    <div
      v-for="item in items"
      :key="item.id"
      :class="[ROW_CLASSES[variant], muted && 'text-eod-muted-foreground']"
    >
      <dt :class="muted ? 'min-w-0' : LABEL_CLASSES[variant]">{{ item.label }}</dt>
      <dd
        :class="
          muted ? 'shrink-0 font-medium whitespace-nowrap tabular-nums' : VALUE_CLASSES[variant]
        "
      >
        {{ item.value }}
      </dd>
    </div>
  </dl>
</template>
