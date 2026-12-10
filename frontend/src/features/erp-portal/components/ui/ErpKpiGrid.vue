<script setup lang="ts">
import { ERP_KPI_GRID_CLASS } from '../../styles'
import type { ErpKpiItem } from '../../types'
import ErpKpiCard from './ErpKpiCard.vue'

defineProps<{
  items: readonly ErpKpiItem[]
  /** Nazwa listy dla czytników ekranu, np. „Podsumowanie”. */
  label: string
}>()
</script>

<template>
  <ul :class="ERP_KPI_GRID_CLASS" :aria-label="label">
    <li v-for="item in items" :key="item.id" class="min-w-0" :data-kpi="item.id">
      <ErpKpiCard
        :label="item.label"
        :value="item.value"
        :description="item.description"
        :tone="item.tone"
      />
    </li>
  </ul>
</template>
