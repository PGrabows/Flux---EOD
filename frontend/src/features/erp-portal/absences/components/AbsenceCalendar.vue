<script setup lang="ts">
import { ChevronLeftIcon, ChevronRightIcon } from '@lucide/vue'
import { computed, ref, watch } from 'vue'

import { ErpSectionCard } from '../../components/ui'
import type { AbsenceCalendarDay, AbsenceLegendItem, AbsencesData } from '../types'
import {
  buildAbsenceCalendar,
  formatCalendarTitle,
  getAbsenceLegend,
  getCalendarWeekdays,
  shiftCalendarMonth,
} from '../utils'

/**
 * Kalendarz miesiąca z nieobecnościami (Figma „Widget / Kalendarz nieobecności”): tabela
 * Pn–Nd liczona date-fns, nawigacja ‹ › między miesiącami (po stronie klienta) i legenda.
 */
const props = defineProps<{
  data: Pick<AbsencesData, 'absences' | 'holidays' | 'asOf'>
  /** Miesiąc początkowy `yyyy-MM`. */
  initialMonth: string
}>()

const month = ref(props.initialMonth)
watch(
  () => props.initialMonth,
  (value) => {
    month.value = value
  },
)

const calendar = computed(() => buildAbsenceCalendar(month.value, props.data))
const tableLabel = computed(() => `Kalendarz nieobecności – ${calendar.value.title}`)
const legend = computed(() => getAbsenceLegend(calendar.value))
const weekdays = getCalendarWeekdays()

const previousTitle = computed(() => formatCalendarTitle(shiftCalendarMonth(month.value, -1)))
const nextTitle = computed(() => formatCalendarTitle(shiftCalendarMonth(month.value, 1)))

function move(delta: number) {
  month.value = shiftCalendarMonth(month.value, delta)
}

const NAV_BUTTON_CLASS =
  'flex size-7 cursor-pointer items-center justify-center rounded-(--eod-radius-xs) border border-eod-border bg-eod-surface text-eod-muted-foreground outline-none hover:bg-eod-input focus-visible:ring-3 focus-visible:ring-ring/50'

/*
 * Kolory dni (Figma): weekend – tekst drugorzędny (kontrast ≥ 4.5:1), dni spoza miesiąca –
 * `--eod-subtle-foreground` (nieaktywne, poza nawigacją), święto – `--eod-calendar-holiday*`.
 */
const DAY_KIND_CLASSES: Record<AbsenceCalendarDay['kind'], string> = {
  workday: 'font-medium text-eod-foreground',
  weekend: 'font-medium text-eod-muted-foreground',
  'leave-pending': 'bg-eod-status-in-approval font-semibold text-eod-status-in-approval-foreground',
  'leave-approved': 'bg-eod-status-approved font-semibold text-eod-status-approved-foreground',
  holiday: 'bg-eod-calendar-holiday font-semibold text-eod-calendar-holiday-foreground',
}
const OUTSIDE_DAY_CLASS = 'font-medium text-eod-subtle-foreground'

const LEGEND_SWATCH_CLASSES: Record<AbsenceLegendItem['kind'], string> = {
  'leave-pending': 'bg-eod-status-in-approval',
  'leave-approved': 'bg-eod-status-approved',
  holiday: 'bg-eod-calendar-holiday',
}

function dayClass(day: AbsenceCalendarDay): string[] {
  return [
    day.isOutside ? OUTSIDE_DAY_CLASS : DAY_KIND_CLASSES[day.kind],
    day.isToday ? 'ring-1 ring-eod-primary-text ring-inset' : '',
  ]
}
</script>

<template>
  <ErpSectionCard :title="calendar.title" data-testid="erp-absences-calendar">
    <template #header-aside>
      <div class="flex shrink-0 gap-2">
        <button
          type="button"
          :class="NAV_BUTTON_CLASS"
          :aria-label="`Poprzedni miesiąc: ${previousTitle}`"
          data-testid="erp-calendar-prev"
          @click="move(-1)"
        >
          <ChevronLeftIcon class="size-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          :class="NAV_BUTTON_CLASS"
          :aria-label="`Następny miesiąc: ${nextTitle}`"
          data-testid="erp-calendar-next"
          @click="move(1)"
        >
          <ChevronRightIcon class="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </template>

    <p class="sr-only" aria-live="polite">{{ calendar.title }}</p>

    <!-- Ujemny margines znosi zewnętrzny odstęp `border-spacing` (6 px między komórkami). -->
    <div class="-m-1.5">
      <!-- Etykieta przez aria-label: ukryty <caption> psuł odstępy `border-spacing` w Chromium. -->
      <table class="w-full table-fixed border-separate border-spacing-1.5" :aria-label="tableLabel">
        <thead>
          <tr>
            <th
              v-for="weekday in weekdays"
              :key="weekday.long"
              scope="col"
              class="p-0 text-[11px] leading-[13px] font-medium text-eod-muted-foreground"
            >
              <abbr :title="weekday.long" class="no-underline">{{ weekday.short }}</abbr>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="week in calendar.weeks" :key="week[0]?.date">
            <td
              v-for="day in week"
              :key="day.date"
              class="p-0"
              :aria-current="day.isToday ? 'date' : undefined"
              :data-kind="day.kind"
              :data-outside="day.isOutside || undefined"
              data-testid="erp-calendar-day"
            >
              <div
                :class="[
                  'flex h-11 items-center justify-center rounded-(--eod-radius-sm) text-[13px] leading-4 tabular-nums',
                  dayClass(day),
                ]"
                :title="day.note"
              >
                <time :datetime="day.date" aria-hidden="true">{{ day.dayOfMonth }}</time>
                <span class="sr-only">{{ day.label }}</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <ul class="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Legenda kalendarza">
      <li
        v-for="item in legend"
        :key="item.kind"
        class="flex items-center gap-2 text-xs leading-[15px] font-medium text-eod-muted-foreground"
      >
        <span
          :class="['size-3.5 shrink-0 rounded-[4px]', LEGEND_SWATCH_CLASSES[item.kind]]"
          aria-hidden="true"
        />
        {{ item.label }}
      </li>
    </ul>
  </ErpSectionCard>
</template>
