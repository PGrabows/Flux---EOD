<script setup lang="ts">
import { ArrowUpDownIcon, ChevronDownIcon } from '@lucide/vue'
import type { AcceptableValue } from 'reka-ui'
import { computed } from 'vue'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import { REQUEST_SORT_LABELS, REQUEST_SORT_OPTIONS } from '../constants'
import type { RequestSort } from '../types'
import { parseRequestSortValue, toRequestSortValue } from '../utils'

const props = defineProps<{ sort: RequestSort }>()

const emit = defineEmits<{ 'update:sort': [sort: RequestSort] }>()

const value = computed(() => toRequestSortValue(props.sort))

function onChange(next: AcceptableValue) {
  const sort = parseRequestSortValue(next)
  if (sort) emit('update:sort', sort)
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS" data-testid="requests-sort">
        <ArrowUpDownIcon class="size-3.5 text-eod-primary-text" aria-hidden="true" />
        Sortuj: {{ REQUEST_SORT_LABELS[sort.key] }}
        <ChevronDownIcon class="size-3.5 text-eod-muted-foreground" aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-64">
      <DropdownMenuRadioGroup :model-value="value" @update:model-value="onChange">
        <DropdownMenuRadioItem
          v-for="option in REQUEST_SORT_OPTIONS"
          :key="option.value"
          :value="option.value"
          class="text-[13px] text-eod-foreground"
        >
          {{ option.label }}
        </DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
