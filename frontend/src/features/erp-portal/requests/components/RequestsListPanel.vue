<script setup lang="ts">
import { SearchIcon } from '@lucide/vue'
import { computed, useId } from 'vue'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { formatResultsRange } from '@/lib/format'
import ListPagination from '@/shared/components/ListPagination.vue'
import { EOD_CARD_CLASS, EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import { ErpEmptyText } from '../../components/ui'
import { useRequestsList } from '../composables/useRequestsList'
import type { RequestRow } from '../types'
import { formatRequestCount } from '../utils'
import RequestListRow from './RequestListRow.vue'
import RequestsFiltersMenu from './RequestsFiltersMenu.vue'
import RequestsListHeader from './RequestsListHeader.vue'
import RequestsSortMenu from './RequestsSortMenu.vue'

/**
 * Karta „Lista wniosków” (Figma 112:860): wyszukiwarka, filtry, sortowanie i paginacja po
 * stronie klienta. Układ jak lista dokumentów – wiersze-karty w `<ul>`, na wąskich ekranach
 * przewijane poziomo.
 */
const props = defineProps<{ requests: readonly RequestRow[] }>()

const emit = defineEmits<{ details: [request: RequestRow] }>()

const titleId = useId()

const list = useRequestsList(() => props.requests)
const {
  query,
  filters,
  sort,
  page,
  sourceTotal,
  total,
  pageItems,
  rangeStart,
  rangeEnd,
  paginationItems,
  activeFilterCount,
  hasCriteria,
  canPrev,
  canNext,
} = list

const countLabel = computed(() => formatRequestCount(total.value))
</script>

<template>
  <section
    :aria-labelledby="titleId"
    :class="[EOD_CARD_CLASS, 'flex min-w-0 flex-col gap-2 px-[18px] py-3']"
    data-testid="requests-panel"
  >
    <div class="flex flex-wrap items-center gap-2">
      <div class="flex flex-col gap-0.5">
        <h2 :id="titleId" class="text-base leading-5 font-semibold text-eod-foreground">
          Lista wniosków
        </h2>
        <p
          class="text-[11px] leading-[14px] text-eod-muted-foreground"
          aria-live="polite"
          data-testid="requests-count"
        >
          {{ countLabel }}
        </p>
      </div>

      <div class="flex-1" />

      <div class="relative w-80 max-w-full">
        <SearchIcon
          class="pointer-events-none absolute top-1/2 left-[13px] size-3.5 -translate-y-1/2 text-eod-muted-foreground"
          aria-hidden="true"
        />
        <Input
          v-model="query"
          type="search"
          aria-label="Szukaj wniosków po nazwie lub numerze"
          placeholder="Szukaj po nazwie lub numerze…"
          autocomplete="off"
          maxlength="100"
          class="h-10 rounded-(--eod-radius-sm) border-eod-border bg-eod-input pr-[13px] pl-9 text-xs text-eod-foreground placeholder:text-eod-muted-foreground md:text-xs dark:bg-eod-input"
          data-testid="requests-search"
        />
      </div>

      <div class="flex flex-wrap gap-2">
        <RequestsFiltersMenu
          :filters="filters"
          :active-count="activeFilterCount"
          @toggle-category="list.setCategory"
          @toggle-status="list.setStatus"
          @clear="list.clearFilters"
        />
        <RequestsSortMenu :sort="sort" @update:sort="list.setSort" />
      </div>
    </div>

    <Separator class="bg-eod-border" />

    <div
      v-if="total === 0"
      class="flex flex-col items-start gap-3 py-4"
      data-testid="requests-empty"
    >
      <ErpEmptyText
        :text="
          sourceTotal > 0 && hasCriteria
            ? 'Brak wniosków spełniających kryteria.'
            : 'Nie masz jeszcze żadnych wniosków.'
        "
      />
      <Button
        v-if="sourceTotal > 0 && hasCriteria"
        type="button"
        variant="outline"
        :class="EOD_OUTLINE_BUTTON_CLASS"
        @click="list.clearFilters"
      >
        Wyczyść filtry
      </Button>
    </div>

    <template v-else>
      <div class="overflow-x-auto">
        <div class="flex min-w-[1040px] flex-col gap-2">
          <RequestsListHeader :sort="sort" @toggle-sort="list.toggleSort" />
          <ul class="flex flex-col gap-2" aria-label="Wnioski">
            <RequestListRow
              v-for="request in pageItems"
              :key="request.id"
              :request="request"
              @details="emit('details', $event)"
            />
          </ul>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 pt-1">
        <p
          class="text-[11px] leading-[14px] text-eod-muted-foreground"
          data-testid="requests-range"
        >
          {{ formatResultsRange(rangeStart, rangeEnd, total) }}
        </p>
        <div class="flex-1" />
        <ListPagination
          label="Paginacja listy wniosków"
          :page="page"
          :items="paginationItems"
          :can-prev="canPrev"
          :can-next="canNext"
          @go-to-page="list.goToPage"
          @prev="list.prevPage"
          @next="list.nextPage"
        />
      </div>
    </template>
  </section>
</template>
