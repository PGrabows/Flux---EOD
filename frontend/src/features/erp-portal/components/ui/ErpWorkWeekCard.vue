<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

import { ERP_SUMMARY_CAPTION_CLASS, ERP_SUMMARY_VALUE_CLASS } from '../../styles'
import type { ErpWeekChartDay } from '../../types'
import { formatErpDuration } from '../../utils/format'
import ErpSectionCard from './ErpSectionCard.vue'
import ErpWeekChart from './ErpWeekChart.vue'

/** Karta „Czas pracy – ten tydzień” (Pulpit i Czas pracy): suma, wymiar i słupki dni. */
const props = withDefaults(
  defineProps<{
    days: readonly ErpWeekChartDay[]
    /** Wymiar tygodnia w minutach („z 32 h”). */
    normMinutes: number
    /** Cel linku „Szczegóły →”; brak – bez linku. */
    detailsTo?: RouteLocationRaw
    title?: string
  }>(),
  { detailsTo: undefined, title: 'Czas pracy – ten tydzień' },
)

const workedMinutes = computed(() => props.days.reduce((sum, day) => sum + (day.minutes ?? 0), 0))
</script>

<template>
  <ErpSectionCard
    :title="title"
    :action-label="detailsTo ? 'Szczegóły' : undefined"
    :action-to="detailsTo"
    data-testid="erp-work-week"
  >
    <p class="flex flex-wrap items-end gap-1.5">
      <span :class="ERP_SUMMARY_VALUE_CLASS" data-testid="erp-work-week-total">
        {{ formatErpDuration(workedMinutes) }}
      </span>
      <span :class="[ERP_SUMMARY_CAPTION_CLASS, 'pb-[3px]']">
        z {{ formatErpDuration(normMinutes) }}
      </span>
    </p>
    <ErpWeekChart :days="days" />
  </ErpSectionCard>
</template>
