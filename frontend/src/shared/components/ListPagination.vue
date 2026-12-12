<script setup lang="ts">
import { ChevronLeftIcon, ChevronRightIcon } from '@lucide/vue'

import { Button } from '@/components/ui/button'

import type { PaginationItem } from '@/lib/pagination'

/**
 * Pasek stron listy (lista dokumentów, lista wniosków Portalu ERP): poprzednia/następna,
 * numery stron i wielokropki (`getPaginationItems` z `@/lib/pagination`).
 */
defineProps<{
  /** Nazwa nawigacji dla czytników ekranu, np. „Paginacja listy dokumentów”. */
  label: string
  page: number
  items: readonly PaginationItem[]
  canPrev: boolean
  canNext: boolean
}>()

const emit = defineEmits<{
  'go-to-page': [page: number]
  prev: []
  next: []
}>()

const baseClass =
  'size-7 rounded-(--eod-radius-xs) p-0 text-xs leading-4 font-medium text-eod-muted-foreground hover:bg-eod-neutral hover:text-eod-foreground disabled:opacity-100 dark:hover:bg-eod-neutral'
</script>

<template>
  <nav :aria-label="label">
    <ul class="flex items-center gap-1">
      <li>
        <Button
          variant="ghost"
          :class="[baseClass, 'disabled:text-eod-disabled-foreground']"
          aria-label="Poprzednia strona"
          :disabled="!canPrev"
          @click="emit('prev')"
        >
          <ChevronLeftIcon class="size-3.5" aria-hidden="true" />
        </Button>
      </li>
      <li v-for="(item, index) in items" :key="item === 'ellipsis' ? `ellipsis-${index}` : item">
        <span
          v-if="item === 'ellipsis'"
          class="flex size-7 items-center justify-center text-xs leading-4 font-medium text-eod-muted-foreground"
          aria-hidden="true"
        >
          …
        </span>
        <Button
          v-else
          variant="ghost"
          :class="[
            baseClass,
            item === page &&
              'bg-eod-primary-soft font-semibold text-eod-primary-text hover:bg-eod-primary-soft hover:text-eod-primary-text dark:hover:bg-eod-primary-soft',
          ]"
          :aria-label="`Strona ${item}`"
          :aria-current="item === page ? 'page' : undefined"
          @click="emit('go-to-page', item)"
        >
          {{ item }}
        </Button>
      </li>
      <li>
        <Button
          variant="ghost"
          :class="[baseClass, 'disabled:text-eod-disabled-foreground']"
          aria-label="Następna strona"
          :disabled="!canNext"
          @click="emit('next')"
        >
          <ChevronRightIcon class="size-3.5" aria-hidden="true" />
        </Button>
      </li>
    </ul>
  </nav>
</template>
