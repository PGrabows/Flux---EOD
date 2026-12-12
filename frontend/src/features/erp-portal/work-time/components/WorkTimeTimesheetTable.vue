<script setup lang="ts">
import { ErpStatusBadge } from '../../components/ui'
import type { WorkTimeRow } from '../types'

/**
 * Tabela „Ewidencja” (Figma 127:1944): kolumny 130/90/90/80/100 px + status. Na wąskich
 * ekranach przewijana poziomo (kontener `overflow-x-auto`).
 */
defineProps<{
  rows: readonly WorkTimeRow[]
  /** Podpis tabeli dla czytników ekranu, np. „Ewidencja – listopad 2026”. */
  caption: string
}>()

const HEAD_CLASS =
  'pb-3.5 text-left text-[11px] leading-[13px] font-medium text-eod-muted-foreground'
const CELL_CLASS = 'border-t border-eod-border py-3.5 text-[13px] leading-4 text-eod-foreground'
</script>

<template>
  <!-- Przewijany obszar dostępny z klawiatury (tabindex) i nazwany dla czytników ekranu. -->
  <div
    role="region"
    :aria-label="caption"
    tabindex="0"
    class="-mx-5 overflow-x-auto px-5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    data-testid="erp-work-time-table"
  >
    <table class="w-full min-w-[640px] table-fixed border-collapse tabular-nums">
      <caption class="sr-only">
        {{
          caption
        }}
      </caption>
      <colgroup>
        <col class="w-[130px]" />
        <col class="w-[90px]" />
        <col class="w-[90px]" />
        <col class="w-[80px]" />
        <col class="w-[100px]" />
        <col />
      </colgroup>
      <thead>
        <tr>
          <th scope="col" :class="HEAD_CLASS">Data</th>
          <th scope="col" :class="HEAD_CLASS">Wejście</th>
          <th scope="col" :class="HEAD_CLASS">Wyjście</th>
          <th scope="col" :class="HEAD_CLASS">Przerwa</th>
          <th scope="col" :class="HEAD_CLASS">Czas pracy</th>
          <th scope="col" :class="HEAD_CLASS">Status</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :key="row.date"
          :aria-current="row.isToday ? 'date' : undefined"
          class="last:*:pb-0"
          data-testid="erp-work-time-row"
        >
          <th scope="row" :class="[CELL_CLASS, 'text-left font-semibold']">
            <time :datetime="row.date">{{ row.dateLabel }}</time>
          </th>
          <td :class="CELL_CLASS">{{ row.clockIn }}</td>
          <td :class="CELL_CLASS">{{ row.clockOut }}</td>
          <td :class="CELL_CLASS">{{ row.breakLabel }}</td>
          <td :class="[CELL_CLASS, 'font-semibold']">{{ row.workedLabel }}</td>
          <td :class="CELL_CLASS">
            <ErpStatusBadge :status="row.status" :tone="row.statusTone" />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
