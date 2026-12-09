<script setup lang="ts">
import { EOD_LINK_CLASS } from '@/shared/styles/eod'
import { ChevronLeftIcon } from '@lucide/vue'

/** Etykieta bieżącej strony, np. numer dokumentu albo „Nowy dokument”. */
defineProps<{ current: string }>()
</script>

<template>
  <nav aria-label="Ścieżka nawigacji">
    <ol class="flex items-center gap-2 text-xs leading-[15px]">
      <li>
        <RouterLink
          :to="{ name: 'documents' }"
          :class="[EOD_LINK_CLASS, 'inline-flex items-center gap-2 leading-[15px]']"
        >
          <ChevronLeftIcon
            class="size-3.5"
            :size="14"
            :stroke-width="2"
            absolute-stroke-width
            aria-hidden="true"
          />
          Dokumenty
        </RouterLink>
      </li>
      <li class="text-eod-muted-foreground" aria-hidden="true">/</li>
      <li class="font-medium text-eod-muted-foreground" aria-current="page">{{ current }}</li>
    </ol>
  </nav>
</template>
