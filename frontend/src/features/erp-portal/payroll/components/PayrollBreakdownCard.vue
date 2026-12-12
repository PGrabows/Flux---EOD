<script setup lang="ts">
import { ChevronDownIcon } from '@lucide/vue'
import { computed, useId } from 'vue'

import { ErpEmptyText, ErpSectionCard, ErpStatList } from '../../components/ui'
import type { PayrollBreakdown } from '../types'

/**
 * Karta „Skład wynagrodzenia”: przychody → Brutto → potrącenia → wyróżnione „Netto do
 * wypłaty”. Okres wybiera się z listy pasków (`v-model:period`, domyślnie najnowszy).
 */
const props = defineProps<{ breakdowns: readonly PayrollBreakdown[] }>()
const period = defineModel<string>('period')

const selectId = useId()

const current = computed(
  () => props.breakdowns.find((item) => item.period === period.value) ?? props.breakdowns[0],
)

const LINE_CLASS = 'flex items-center justify-between gap-3 text-[13px] leading-4'
</script>

<template>
  <ErpSectionCard title="Skład wynagrodzenia" data-testid="erp-payroll-breakdown">
    <template v-if="current" #header-aside>
      <label :for="selectId" class="sr-only">Okres składu wynagrodzenia</label>
      <div class="relative flex shrink-0 items-center">
        <!-- Natywny select – dostępny z klawiatury i czytników; wygląd linku jak w Figmie. -->
        <select
          :id="selectId"
          :value="current.period"
          class="cursor-pointer appearance-none rounded-sm bg-transparent pr-4 text-right text-xs leading-4 font-semibold text-eod-primary-text outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          data-testid="erp-payroll-period"
          @change="period = ($event.target as HTMLSelectElement).value"
        >
          <option
            v-for="item in breakdowns"
            :key="item.period"
            :value="item.period"
            class="bg-eod-surface text-eod-foreground"
          >
            {{ item.periodLabel }}
          </option>
        </select>
        <ChevronDownIcon
          class="pointer-events-none absolute right-0 size-3 text-eod-primary-text"
          aria-hidden="true"
        />
      </div>
    </template>

    <template v-if="current">
      <!-- Przychody → Brutto → potrącenia → Netto (odstępy 14 px jak w jednej liście). -->
      <div class="flex flex-col gap-3.5" aria-live="polite">
        <ErpStatList v-if="current.earnings.length" :items="current.earnings" variant="breakdown" />
        <dl
          :class="[
            LINE_CLASS,
            'border-y border-eod-border py-3.5 font-semibold text-eod-foreground',
          ]"
          data-testid="erp-payroll-gross"
        >
          <dt>Brutto</dt>
          <dd class="shrink-0 whitespace-nowrap tabular-nums">{{ current.grossLabel }}</dd>
        </dl>
        <ErpStatList
          v-if="current.deductions.length"
          :items="current.deductions"
          variant="breakdown"
          muted
        />
        <!-- Wyróżnienie netto – kolory akcentu (Figma: tło primary-soft, tekst primary). -->
        <dl
          class="flex items-center justify-between gap-3 rounded-(--eod-radius-md) bg-eod-primary-soft px-3.5 py-3 text-eod-primary-text"
          data-testid="erp-payroll-net"
        >
          <dt class="text-[13px] leading-4 font-semibold">Netto do wypłaty</dt>
          <dd class="shrink-0 text-[15px] leading-[18px] font-bold whitespace-nowrap tabular-nums">
            {{ current.netLabel }}
          </dd>
        </dl>
      </div>
    </template>
    <ErpEmptyText v-else text="Brak danych o wynagrodzeniu." />
  </ErpSectionCard>
</template>
