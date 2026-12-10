<script setup lang="ts">
import { ArrowDownIcon, ArrowUpIcon } from '@lucide/vue'

import { REQUEST_LIST_COLUMNS, REQUEST_SORT_LABELS } from '../constants'
import type { RequestSort, RequestSortKey } from '../types'

const props = defineProps<{ sort: RequestSort }>()

const emit = defineEmits<{ 'toggle-sort': [key: RequestSortKey] }>()

const DIRECTION_LABELS: Record<RequestSortKey, Record<RequestSort['direction'], string>> = {
  updatedAt: { desc: 'od najnowszych', asc: 'od najstarszych' },
  title: { asc: 'A–Z', desc: 'Z–A' },
}

/** Etykieta przycisku kolumny – przekazuje stan sortowania (lista, nie tabela – bez aria-sort). */
function sortLabel(key: RequestSortKey): string {
  const name = REQUEST_SORT_LABELS[key]
  if (props.sort.key !== key) return `Sortuj według: ${name}`
  const current = DIRECTION_LABELS[key][props.sort.direction]
  const next = DIRECTION_LABELS[key][props.sort.direction === 'desc' ? 'asc' : 'desc']
  return `${name}, sortowanie ${current}. Zmień na ${next}`
}

const buttonClass =
  'inline-flex items-center gap-1 rounded-sm outline-none hover:text-eod-foreground focus-visible:ring-3 focus-visible:ring-ring/50'
</script>

<template>
  <!-- Nagłówek wizualny nad listą <ul> (wzorzec listy dokumentów). -->
  <div
    class="flex items-center gap-4 py-1 pr-3.5 pl-4 text-[11px] leading-4 font-semibold text-eod-muted-foreground"
    data-testid="requests-list-header"
  >
    <span :class="REQUEST_LIST_COLUMNS.icon" aria-hidden="true" />
    <span :class="REQUEST_LIST_COLUMNS.request">
      <button
        type="button"
        :class="[buttonClass, sort.key === 'title' && 'text-eod-primary-text']"
        :aria-label="sortLabel('title')"
        @click="emit('toggle-sort', 'title')"
      >
        Wniosek
        <template v-if="sort.key === 'title'">
          <ArrowDownIcon v-if="sort.direction === 'desc'" class="size-3" aria-hidden="true" />
          <ArrowUpIcon v-else class="size-3" aria-hidden="true" />
        </template>
      </button>
    </span>
    <span :class="REQUEST_LIST_COLUMNS.category">Kategoria</span>
    <span :class="REQUEST_LIST_COLUMNS.subject">Dotyczy</span>
    <span :class="REQUEST_LIST_COLUMNS.updatedAt">
      <button
        type="button"
        :class="[buttonClass, sort.key === 'updatedAt' && 'text-eod-primary-text']"
        :aria-label="sortLabel('updatedAt')"
        data-testid="requests-sort-updated"
        @click="emit('toggle-sort', 'updatedAt')"
      >
        Ostatnia zmiana
        <template v-if="sort.key === 'updatedAt'">
          <ArrowDownIcon v-if="sort.direction === 'desc'" class="size-3" aria-hidden="true" />
          <ArrowUpIcon v-else class="size-3" aria-hidden="true" />
        </template>
      </button>
    </span>
    <span :class="REQUEST_LIST_COLUMNS.status">Status</span>
    <span class="flex-1" aria-hidden="true" />
    <span :class="REQUEST_LIST_COLUMNS.action" aria-hidden="true" />
  </div>
</template>
