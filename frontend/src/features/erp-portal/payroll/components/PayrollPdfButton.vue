<script setup lang="ts">
import { ArrowDownIcon } from '@lucide/vue'

import { EOD_LINK_CLASS } from '@/shared/styles/eod'

/** Przycisk „PDF ↓” (Figma) – nazwa dokumentu trafia do opisu dla czytników ekranu. */
defineProps<{ documentName: string }>()

const emit = defineEmits<{ click: [] }>()
</script>

<template>
  <button
    type="button"
    :class="[
      EOD_LINK_CLASS,
      'inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap',
    ]"
    :aria-label="`Pobierz PDF: ${documentName}`"
    data-testid="erp-payroll-pdf"
    @click="emit('click')"
  >
    PDF
    <ArrowDownIcon class="size-3" :stroke-width="2" aria-hidden="true" />
  </button>
</template>
