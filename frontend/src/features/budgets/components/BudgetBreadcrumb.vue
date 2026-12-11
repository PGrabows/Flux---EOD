<script setup lang="ts">
import { EOD_LINK_CLASS } from '@/shared/styles/eod'
import { ChevronLeftIcon } from '@lucide/vue'

defineProps<{ code: string }>()
</script>

<template>
  <nav aria-label="Ścieżka nawigacji">
    <ol class="flex items-center gap-1.5 text-xs leading-4 font-semibold text-eod-primary-text">
      <li>
        <RouterLink
          :to="{ name: 'budgets' }"
          :class="[EOD_LINK_CLASS, 'inline-flex items-center gap-0.5']"
        >
          <ChevronLeftIcon class="size-3.5" aria-hidden="true" />
          Budżety
        </RouterLink>
      </li>
      <li aria-hidden="true">/</li>
      <li aria-current="page">{{ code }}</li>
    </ol>
  </nav>
</template>
