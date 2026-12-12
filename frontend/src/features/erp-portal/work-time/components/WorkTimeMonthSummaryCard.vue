<script setup lang="ts">
import { ErpSectionCard, ErpStatList } from '../../components/ui'
import { ERP_SUMMARY_CAPTION_CLASS, ERP_SUMMARY_VALUE_CLASS } from '../../styles'
import type { WorkTimeMonthSummary } from '../types'

/** Karta „Rozliczenie miesiąca” (Figma 127:2124): suma, pasek postępu i statystyki. */
defineProps<{ summary: WorkTimeMonthSummary }>()
</script>

<template>
  <ErpSectionCard title="Rozliczenie miesiąca" data-testid="erp-work-time-month">
    <p class="flex flex-wrap items-end gap-1.5">
      <span :class="ERP_SUMMARY_VALUE_CLASS" data-testid="erp-work-time-month-total">
        {{ summary.workedLabel }}
      </span>
      <span :class="[ERP_SUMMARY_CAPTION_CLASS, 'pb-[3px]']">z {{ summary.normLabel }}</span>
    </p>

    <div
      role="progressbar"
      aria-label="Realizacja wymiaru miesiąca"
      aria-valuemin="0"
      :aria-valuemax="summary.normMinutes"
      :aria-valuenow="Math.min(summary.workedMinutes, summary.normMinutes)"
      :aria-valuetext="`${summary.workedLabel} z ${summary.normLabel}`"
      class="h-2 w-full overflow-hidden rounded-[4px] bg-eod-chart-track"
    >
      <div
        class="h-full bg-eod-primary"
        :style="{ width: `${summary.progressPercent}%` }"
        data-testid="erp-work-time-progress-fill"
      />
    </div>

    <ErpStatList :items="summary.stats" />
  </ErpSectionCard>
</template>
