<script setup lang="ts">
import { ListFilterIcon } from '@lucide/vue'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import { ERP_REQUEST_CATEGORY_LABELS, ERP_REQUEST_STATUS_LABELS } from '../../constants'
import type { ErpRequestCategory, ErpRequestStatus } from '../../schemas'
import { REQUEST_CATEGORIES, REQUEST_STATUSES } from '../constants'
import type { RequestFilterCriteria } from '../types'

/**
 * Prosty panel filtrów (menu z polami wyboru) – kategorie i statusy działają od razu.
 * Lista ma tylko dwa kryteria, więc bez wysuwanego panelu jak w dokumentach
 * (`DocumentFiltersSheet`) – ten sam styl przycisku i licznik aktywnych filtrów.
 */
defineProps<{ filters: RequestFilterCriteria; activeCount: number }>()

const emit = defineEmits<{
  'toggle-category': [category: ErpRequestCategory, checked: boolean]
  'toggle-status': [status: ErpRequestStatus, checked: boolean]
  clear: []
}>()

const itemClass = 'text-[13px] text-eod-foreground'
const labelClass = 'text-[11px] font-semibold text-eod-muted-foreground'

// Wybór pola nie zamyka menu – można zaznaczyć kilka kryteriów naraz.
const keepOpen = (event: Event) => event.preventDefault()
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS" data-testid="requests-filters">
        <ListFilterIcon class="size-3.5 text-eod-primary-text" aria-hidden="true" />
        Filtry
        <template v-if="activeCount > 0">
          <span
            class="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-eod-primary px-1 text-[11px] leading-none font-semibold text-eod-primary-foreground"
            aria-hidden="true"
            data-testid="requests-filters-count"
          >
            {{ activeCount }}
          </span>
          <span class="sr-only">, aktywne: {{ activeCount }}</span>
        </template>
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-60">
      <DropdownMenuGroup>
        <DropdownMenuLabel :class="labelClass">Kategoria</DropdownMenuLabel>
        <DropdownMenuCheckboxItem
          v-for="category in REQUEST_CATEGORIES"
          :key="category"
          :class="itemClass"
          :model-value="filters.categories.includes(category)"
          @select="keepOpen"
          @update:model-value="(checked: boolean) => emit('toggle-category', category, checked)"
        >
          {{ ERP_REQUEST_CATEGORY_LABELS[category] }}
        </DropdownMenuCheckboxItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel :class="labelClass">Status</DropdownMenuLabel>
        <DropdownMenuCheckboxItem
          v-for="status in REQUEST_STATUSES"
          :key="status"
          :class="itemClass"
          :model-value="filters.statuses.includes(status)"
          @select="keepOpen"
          @update:model-value="(checked: boolean) => emit('toggle-status', status, checked)"
        >
          {{ ERP_REQUEST_STATUS_LABELS[status] }}
        </DropdownMenuCheckboxItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        :class="[itemClass, 'font-semibold text-eod-primary-text']"
        :disabled="activeCount === 0"
        @select="emit('clear')"
      >
        Wyczyść filtry
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
