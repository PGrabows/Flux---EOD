<script setup lang="ts">
import { computed } from 'vue'

import { ErpBadge } from '../../components/ui'
import type { PayslipRow } from '../types'
import PayrollPdfButton from './PayrollPdfButton.vue'

/**
 * Tabela „Paski wypłat” (Figma: kolumny 170/130/110/110/reszta/70 px, wiersze oddzielone
 * liniami co 14 px). Na wąskich ekranach przewija się poziomo.
 */
const props = defineProps<{
  rows: readonly PayslipRow[]
  /** Waluta kwot (kolumny bez waluty – podana w podpisie tabeli). */
  currency: string
}>()

const caption = computed(() => `Paski wypłat (kwoty w ${props.currency})`)

const emit = defineEmits<{ download: [row: PayslipRow] }>()

const HEAD_CELL_CLASS =
  'pb-3.5 text-left align-middle text-[11px] leading-[13px] font-medium text-eod-muted-foreground'
// Wiersz 49 px (linia + 14 + 20 + 14); ostatni bez dolnego odstępu – dalej padding karty.
const CELL_CLASS =
  'border-t border-eod-border py-3.5 text-left align-middle h-[49px] group-last:h-[35px] group-last:pb-0 text-[13px] leading-4 text-eod-foreground'
</script>

<template>
  <!-- Przewijany obszar dostępny z klawiatury (tabindex) i nazwany dla czytników ekranu. -->
  <div
    role="region"
    :aria-label="caption"
    tabindex="0"
    class="-mx-5 overflow-x-auto px-5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
  >
    <table class="w-full min-w-[660px] table-fixed border-collapse" data-testid="erp-payslip-table">
      <caption class="sr-only">
        {{
          caption
        }}
      </caption>
      <colgroup>
        <col class="w-[170px]" />
        <col class="w-[130px]" />
        <col class="w-[110px]" />
        <col class="w-[110px]" />
        <col />
        <col class="w-[70px]" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col" :class="HEAD_CELL_CLASS">Okres</th>
          <th scope="col" :class="HEAD_CELL_CLASS">Data wypłaty</th>
          <th scope="col" :class="HEAD_CELL_CLASS">Brutto</th>
          <th scope="col" :class="HEAD_CELL_CLASS">Netto</th>
          <th scope="col" :class="HEAD_CELL_CLASS">Uwagi</th>
          <th scope="col" :class="HEAD_CELL_CLASS"><span class="sr-only">Pobierz</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id" class="group" data-testid="erp-payslip-row">
          <th scope="row" :class="[CELL_CLASS, 'font-semibold']">{{ row.periodLabel }}</th>
          <td :class="CELL_CLASS">{{ row.paidOnLabel }}</td>
          <td :class="[CELL_CLASS, 'tabular-nums']">{{ row.grossLabel }}</td>
          <td :class="[CELL_CLASS, 'font-semibold tabular-nums']">{{ row.netLabel }}</td>
          <td :class="CELL_CLASS">
            <ErpBadge v-if="row.note">{{ row.note }}</ErpBadge>
          </td>
          <td :class="[CELL_CLASS, 'text-right']">
            <PayrollPdfButton
              :document-name="`pasek wypłaty – ${row.periodLabel}`"
              @click="emit('download', row)"
            />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
