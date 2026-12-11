<script setup lang="ts">
import { CheckIcon, XIcon } from '@lucide/vue'

import type { WorkflowStepState } from '../types'

/**
 * Znacznik kroku osi postępu (obieg dokumentu, kreator „Dodaj dokument”): kółko stanu
 * i linia do następnego kroku – aktywna za ukończonym krokiem. Dekoracyjny: stan kroku
 * przekazuje czytnikom ekranu tekst rodzica.
 */
defineProps<{
  state: WorkflowStepState
  /** Numer kroku (1…n) – widoczny w stanie `pending`. */
  number: number
  /** Ostatni krok – bez linii. */
  isLast: boolean
}>()

const ICON_PROPS = { size: 14, strokeWidth: 2, absoluteStrokeWidth: true } as const
</script>

<template>
  <div class="flex items-center" aria-hidden="true">
    <span
      v-if="state === 'completed'"
      class="flex size-7 shrink-0 items-center justify-center rounded-full bg-eod-primary text-eod-primary-foreground"
    >
      <CheckIcon v-bind="ICON_PROPS" class="size-3.5" />
    </span>
    <span
      v-else-if="state === 'current'"
      class="flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-eod-primary bg-eod-surface"
    >
      <span class="size-2.5 rounded-full bg-eod-primary" />
    </span>
    <span
      v-else-if="state === 'rejected'"
      class="flex size-7 shrink-0 items-center justify-center rounded-full bg-eod-status-rejected text-eod-status-rejected-foreground"
    >
      <XIcon v-bind="ICON_PROPS" class="size-3.5" />
    </span>
    <span
      v-else
      class="flex size-7 shrink-0 items-center justify-center rounded-full border border-eod-border bg-eod-neutral text-xs leading-[15px] font-semibold text-eod-muted-foreground"
    >
      {{ number }}
    </span>
    <span
      v-if="!isLast"
      :class="['h-0.5 min-w-px flex-1', state === 'completed' ? 'bg-eod-primary' : 'bg-eod-border']"
    />
  </div>
</template>
