<script setup lang="ts">
import { CircleAlertIcon } from '@lucide/vue'
import { useId } from 'vue'

import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import ListPagination from '@/shared/components/ListPagination.vue'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import { useDocumentList } from '../composables/useDocumentList'
import { formatResultsRange } from '../utils/format'
import DocumentActiveFilters from './DocumentActiveFilters.vue'
import DocumentFiltersSheet from './DocumentFiltersSheet.vue'
import DocumentListHeader from './DocumentListHeader.vue'
import DocumentListToolbar from './DocumentListToolbar.vue'
import DocumentRow from './DocumentRow.vue'
import DocumentsEmptyState from './DocumentsEmptyState.vue'

const titleId = useId()

const list = useDocumentList()
const {
  query,
  filters,
  sortDirection,
  page,
  total,
  pageItems,
  rangeStart,
  rangeEnd,
  paginationItems,
  activeFilters,
  activeFilterCount,
  hasActiveFilters,
  isEmpty,
  isPending,
  isError,
  isUpdating,
  canPrev,
  canNext,
} = list
</script>

<template>
  <section
    :aria-labelledby="titleId"
    class="flex flex-col gap-2 rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface px-[18px] py-3"
  >
    <DocumentListToolbar
      v-model:query="query"
      :title-id="titleId"
      :total="total"
      :sort-direction="sortDirection"
      @update:sort-direction="list.setSortDirection"
    >
      <template #filters>
        <DocumentFiltersSheet
          :query="query"
          :applied="filters"
          :active-count="activeFilterCount"
          @apply="list.applyFilters"
        />
      </template>
    </DocumentListToolbar>

    <Separator class="bg-eod-border" />

    <DocumentActiveFilters
      v-if="activeFilters.length > 0"
      :filters="activeFilters"
      @remove="list.removeFilter"
      @clear="list.clearFilters"
    />

    <div
      v-if="isPending"
      aria-busy="true"
      role="group"
      aria-label="Wczytywanie listy dokumentów"
      class="flex flex-col gap-2"
      data-testid="documents-loading"
    >
      <Skeleton
        v-for="index in 5"
        :key="index"
        class="h-[72px] rounded-(--eod-radius-md) bg-eod-neutral"
      />
    </div>

    <!-- Wyszukiwarka i filtry zostają – kryteria można zmienić także po błędzie. -->
    <div
      v-else-if="isError"
      role="alert"
      class="flex flex-col items-center gap-3 px-6 py-12 text-center"
    >
      <CircleAlertIcon class="size-6 text-eod-status-rejected-foreground" aria-hidden="true" />
      <p class="text-sm font-semibold text-eod-foreground">Nie udało się wczytać dokumentów.</p>
      <Button variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS" @click="list.refetch()">
        Spróbuj ponownie
      </Button>
    </div>

    <DocumentsEmptyState
      v-else-if="isEmpty"
      v-bind="
        hasActiveFilters
          ? {
              title: 'Brak dokumentów spełniających kryteria',
              description:
                'Zmień kryteria wyszukiwania lub wyczyść filtry, aby zobaczyć wszystkie dokumenty.',
              showClear: true,
            }
          : {
              title: 'Brak dokumentów',
              description: 'Nie dodano jeszcze żadnych dokumentów.',
              showClear: false,
            }
      "
      @clear="list.clearFilters"
    />

    <template v-else>
      <div
        :class="['overflow-x-auto transition-opacity', isUpdating && 'opacity-60']"
        :aria-busy="isUpdating"
      >
        <div class="flex min-w-[1040px] flex-col gap-2">
          <DocumentListHeader
            :sort-direction="sortDirection"
            @toggle-sort="list.toggleSortDirection"
          />
          <ul class="flex flex-col gap-2" aria-label="Dokumenty">
            <DocumentRow v-for="document in pageItems" :key="document.id" :document="document" />
          </ul>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 pt-1">
        <p class="text-[11px] leading-[14px] text-eod-muted-foreground">
          {{ formatResultsRange(rangeStart, rangeEnd, total ?? 0) }}
        </p>
        <div class="flex-1" />
        <ListPagination
          label="Paginacja listy dokumentów"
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
