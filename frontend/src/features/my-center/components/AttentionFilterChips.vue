<script setup lang="ts">
import type { AttentionFilter, AttentionFilterOption } from '../types'

defineProps<{ options: readonly AttentionFilterOption[] }>()

const filter = defineModel<AttentionFilter>({ required: true })
</script>

<template>
  <!-- Filtr jednokrotnego wyboru: przyciski przełączane (`aria-pressed`) w nazwanej grupie. -->
  <div role="group" aria-label="Filtruj sprawy według typu" class="flex flex-wrap gap-2">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="filter === option.value"
      :data-active="filter === option.value || undefined"
      :class="[
        'inline-flex items-center gap-2 rounded-full border py-[7px] pr-2.5 pl-3.5 text-xs leading-4 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        filter === option.value
          ? 'border-eod-primary-soft-border bg-eod-primary-soft font-semibold text-eod-primary-text'
          : 'border-eod-border bg-eod-surface font-medium text-eod-muted-foreground hover:bg-eod-input',
      ]"
      data-testid="my-center-filter"
      @click="filter = option.value"
    >
      {{ option.label }}
      <span
        :class="[
          'rounded-full px-1.5 py-px text-[11px] leading-[14px] font-semibold tabular-nums',
          filter === option.value
            ? 'bg-eod-primary-soft-strong text-eod-primary-text'
            : 'bg-eod-neutral text-eod-muted-foreground',
        ]"
      >
        <span class="sr-only">, liczba spraw: </span>{{ option.count }}
      </span>
    </button>
  </div>
</template>
