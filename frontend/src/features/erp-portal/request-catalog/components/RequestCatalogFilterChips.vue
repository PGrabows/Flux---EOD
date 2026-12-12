<script setup lang="ts">
import { REQUEST_CATALOG_FILTERS } from '../constants'
import type { RequestCatalogFilter } from '../types'

const filter = defineModel<RequestCatalogFilter>({ required: true })
</script>

<template>
  <!-- Filtr jednokrotnego wyboru: przyciski przełączane (`aria-pressed`) w nazwanej grupie. -->
  <div role="group" aria-label="Kategoria wniosku" class="flex flex-wrap gap-3">
    <button
      v-for="option in REQUEST_CATALOG_FILTERS"
      :key="option.value"
      type="button"
      :aria-pressed="filter === option.value"
      :class="[
        'rounded-full border px-3.5 py-2 text-xs leading-[15px] transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        filter === option.value
          ? 'border-eod-primary-soft-border bg-eod-primary-soft font-semibold text-eod-primary-text'
          : 'border-eod-border bg-eod-surface font-medium text-eod-muted-foreground hover:bg-eod-input hover:text-eod-foreground',
      ]"
      data-testid="request-catalog-filter"
      @click="filter = option.value"
    >
      {{ option.label }}
    </button>
  </div>
</template>
