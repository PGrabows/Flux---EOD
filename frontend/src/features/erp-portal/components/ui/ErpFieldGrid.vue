<script setup lang="ts">
import type { ErpLabeledValue } from '../../types'

/**
 * Siatka pól „etykieta / wartość” (Figma „Moje dane”: 3 kolumny, odstęp 24 px, wiersze co
 * 14 px) jako lista opisów `<dl>`. Na wąskich ekranach – 1, potem 2 kolumny.
 */
defineProps<{ fields: readonly ErpLabeledValue[] }>()
</script>

<template>
  <dl class="grid grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2 md:grid-cols-3">
    <div
      v-for="field in fields"
      :key="field.id"
      class="flex min-w-0 flex-col gap-0.5"
      data-testid="erp-field"
    >
      <dt class="text-[11px] leading-[13px] font-medium text-eod-muted-foreground">
        {{ field.label }}
      </dt>
      <dd class="text-[13px] leading-4 font-semibold break-words text-eod-foreground">
        {{ field.value }}
      </dd>
    </div>
  </dl>
</template>
