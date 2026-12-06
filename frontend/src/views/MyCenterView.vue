<script setup lang="ts">
import { CircleAlertIcon } from '@lucide/vue'
import { useRouter } from 'vue-router'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AttentionFilterChips,
  AttentionList,
  MyCenterEmptyState,
  MyCenterHeader,
  MyCenterKpiCards,
  useMyCenterList,
  useMyCenterQuery,
} from '@/features/my-center'
import type { AttentionRow } from '@/features/my-center'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

const router = useRouter()

const { data, isPending, isError, refetch } = useMyCenterQuery()

const { query, filter, kpis, filterOptions, sections, isEmpty, resetCriteria } = useMyCenterList(
  () => data.value,
)

/**
 * Sprawa powiązana z dokumentem w EOD otwiera jego szczegóły; pozostałe (dokument spoza
 * modułu dokumentów) – listę dokumentów.
 */
function openDocument(row: AttentionRow) {
  void router.push(
    row.documentId
      ? { name: 'document-details', params: { id: row.documentId } }
      : { name: 'documents' },
  )
}
</script>

<template>
  <div class="flex flex-1 flex-col gap-6 bg-eod-page px-4 pt-9 pb-8 md:px-10">
    <MyCenterHeader v-model:query="query" :show-search="!!data && !isEmpty" />

    <section
      v-if="isPending"
      aria-busy="true"
      aria-label="Wczytywanie spraw"
      class="flex flex-col gap-4"
      data-testid="my-center-loading"
    >
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Skeleton
          v-for="index in 4"
          :key="index"
          class="h-[98px] rounded-(--eod-radius-lg) bg-eod-neutral"
        />
      </div>
      <Skeleton
        v-for="index in 4"
        :key="`row-${index}`"
        class="h-[82px] rounded-(--eod-radius-md) bg-eod-neutral"
      />
    </section>

    <!-- Błąd odświeżenia przy istniejących danych nie chowa listy. -->
    <section
      v-else-if="isError && !data"
      role="alert"
      class="flex flex-col items-center gap-3 rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface px-6 py-12 text-center"
    >
      <CircleAlertIcon class="size-6 text-eod-status-rejected-foreground" aria-hidden="true" />
      <p class="text-sm font-semibold text-eod-foreground">Nie udało się wczytać spraw.</p>
      <Button variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS" @click="refetch()">
        Spróbuj ponownie
      </Button>
    </section>

    <template v-else-if="data">
      <MyCenterEmptyState v-if="isEmpty" variant="empty" />

      <template v-else>
        <MyCenterKpiCards :kpis="kpis" />
        <AttentionFilterChips v-model="filter" :options="filterOptions" />
        <AttentionList :sections="sections" @open="openDocument" @clear="resetCriteria" />
      </template>
    </template>
  </div>
</template>
