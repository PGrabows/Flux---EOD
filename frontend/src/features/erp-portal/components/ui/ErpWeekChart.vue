<script setup lang="ts">
import { format, parseISO } from 'date-fns'
import { pl } from 'date-fns/locale'

import type { ErpWeekChartDay } from '../../types'
import { formatErpDuration, formatErpHours } from '../../utils/format'

/**
 * Słupki dni tygodnia (HTML/CSS – wzorzec jak `BudgetMonthlyChart`). Wysokość: 8 px na
 * godzinę (8 h = 64 px, Figma), maks. `maxBarHeight`. Dzień bez pracy/święto – niski tor.
 */
const props = withDefaults(
  defineProps<{
    days: readonly ErpWeekChartDay[]
    /** Piksele na godzinę pracy. */
    pxPerHour?: number
    maxBarHeight?: number
  }>(),
  { pxPerHour: 8, maxBarHeight: 80 },
)

const TRACK_HEIGHT = 4

function barHeight(day: ErpWeekChartDay): number {
  if (!day.minutes) return TRACK_HEIGHT
  return Math.max(TRACK_HEIGHT, Math.min(props.maxBarHeight, (day.minutes / 60) * props.pxPerHour))
}

/** Wartość nad słupkiem: święto, „0 h” (dzień bez pracy) albo „—” (brak danych). */
function valueLabel(day: ErpWeekChartDay): string {
  if (day.note) return day.note
  return day.minutes === null ? '—' : formatErpHours(day.minutes)
}

/** Opis dla czytników ekranu: „czwartek, 12 listopada: 6 h (dziś)”. */
function srLabel(day: ErpWeekChartDay): string {
  const date = format(parseISO(day.date), 'EEEE, d MMMM', { locale: pl })
  const value = day.note ?? (day.minutes === null ? 'brak danych' : formatErpDuration(day.minutes))
  return `${date}: ${value}${day.isToday ? ' (dziś)' : ''}`
}
</script>

<template>
  <ol class="flex items-end gap-3" aria-label="Czas pracy w dniach tygodnia">
    <li
      v-for="day in days"
      :key="day.date"
      class="flex h-28 min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
      :aria-current="day.isToday ? 'date' : undefined"
      data-testid="erp-week-day"
    >
      <span class="sr-only">{{ srLabel(day) }}</span>
      <span
        class="text-[11px] leading-[13px] font-medium whitespace-nowrap text-eod-muted-foreground"
        aria-hidden="true"
        data-testid="erp-week-value"
      >
        {{ valueLabel(day) }}
      </span>
      <!--
        Bieżący dzień – --eod-primary-muted (jaśniejszy w Light, w Dark odróżnia się od
        --eod-primary); dzień bez pracy – tor --eod-chart-track.
      -->
      <span
        :class="[
          'w-7 shrink-0 rounded-md',
          !day.minutes
            ? 'bg-eod-chart-track'
            : day.isToday
              ? 'bg-eod-primary-muted'
              : 'bg-eod-primary',
        ]"
        :style="{ height: `${barHeight(day)}px` }"
        aria-hidden="true"
        data-testid="erp-week-bar"
      />
      <span
        :class="[
          'text-xs leading-[15px]',
          day.isToday
            ? 'font-semibold text-eod-primary-text'
            : 'font-medium text-eod-muted-foreground',
        ]"
        aria-hidden="true"
      >
        {{ day.label }}
      </span>
    </li>
  </ol>
</template>
