<script setup lang="ts">
import { refDebounced } from '@vueuse/core'
import { computed, useTemplateRef } from 'vue'

import { Button } from '@/components/ui/button'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import { ErpEmptyText, ErpSearchInput } from '../../components/ui'
import { ERP_CARD_GRID_CLASS } from '../../styles'
import { useRequestCatalog } from '../composables/useRequestCatalog'
import type { RequestCatalogItem } from '../types'
import { formatRequestTypeCount } from '../utils'
import RequestCatalogFilterChips from './RequestCatalogFilterChips.vue'
import RequestTypeCard from './RequestTypeCard.vue'

/**
 * Katalog rodzajów wniosków (Figma 190:90): wyszukiwarka, chipy kategorii i grupy kart.
 * Grupy bez wyników znikają, licznik grupy liczy widoczne karty.
 */
const props = defineProps<{ items: readonly RequestCatalogItem[] }>()

/** Opóźnienie komunikatu o liczbie wyników (filtrowanie jest natychmiastowe). */
const ANNOUNCE_DELAY_MS = 300

const { query, filter, groups, hasCriteria, clearFilters } = useRequestCatalog(() => props.items)

const search = useTemplateRef<InstanceType<typeof ErpSearchInput>>('search')

const resultsLabel = computed(() =>
  formatRequestTypeCount(groups.value.reduce((sum, group) => sum + group.cards.length, 0)),
)
const announcedResults = refDebounced(resultsLabel, ANNOUNCE_DELAY_MS)

// Przycisk znika po wyczyszczeniu – fokus wraca do wyszukiwarki, nie na początek strony.
function onClearFilters() {
  clearFilters()
  search.value?.focus()
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap items-center gap-3" data-testid="request-catalog-toolbar">
      <ErpSearchInput
        ref="search"
        v-model="query"
        label="Szukaj wniosku lub formularza"
        placeholder="Szukaj wniosku lub formularza…"
        width-class="w-[360px]"
        data-testid="request-catalog-search"
      />
      <span class="hidden flex-1 lg:block" aria-hidden="true" />
      <RequestCatalogFilterChips v-model="filter" />
    </div>

    <!-- Liczba wyników dla czytników ekranu – z opóźnieniem, żeby nie czytać każdej litery. -->
    <p class="sr-only" aria-live="polite" data-testid="request-catalog-live">
      {{ announcedResults }}
    </p>

    <template v-if="groups.length">
      <section
        v-for="group in groups"
        :key="group.id"
        :aria-labelledby="`request-catalog-${group.id}`"
        class="flex flex-col gap-3"
        :data-group="group.id"
        data-testid="request-catalog-group"
      >
        <h2
          :id="`request-catalog-${group.id}`"
          class="flex items-baseline gap-2 text-sm leading-[17px] font-semibold text-eod-foreground"
        >
          {{ group.title }}
          <span
            class="text-xs leading-[15px] font-medium text-eod-muted-foreground tabular-nums"
            data-testid="request-catalog-group-count"
          >
            <span class="sr-only">, liczba: </span>{{ group.cards.length }}
          </span>
        </h2>
        <ul :class="[ERP_CARD_GRID_CLASS, 'items-start']">
          <RequestTypeCard v-for="card in group.cards" :key="card.type" :card="card" />
        </ul>
      </section>
    </template>

    <div v-else class="flex flex-col items-start gap-3 py-4" data-testid="request-catalog-empty">
      <ErpEmptyText
        :text="
          hasCriteria
            ? 'Brak wniosków spełniających kryteria.'
            : 'Brak dostępnych rodzajów wniosków.'
        "
      />
      <Button
        v-if="hasCriteria"
        type="button"
        variant="outline"
        :class="EOD_OUTLINE_BUTTON_CLASS"
        @click="onClearFilters"
      >
        Wyczyść filtry
      </Button>
    </div>
  </div>
</template>
