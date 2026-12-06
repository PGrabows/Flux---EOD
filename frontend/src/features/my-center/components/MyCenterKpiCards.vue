<script setup lang="ts">
import { computed } from 'vue'

import { pluralizePl } from '@/lib/format'

import { MY_CENTER_CARD_CLASS } from '../styles'
import type { MyCenterKpis } from '../types'
import { formatUrgentTypesCaption } from '../utils/attention'

const props = defineProps<{ kpis: MyCenterKpis }>()

interface KpiCard {
  id: string
  label: string
  value: number
  description: string
  /** Wartość w kolorze ostrzegawczym (pilne terminy). */
  danger?: boolean
}

function substitutionCaption(people: readonly string[]): string {
  if (people.length === 0) return 'brak zastępstw'
  if (people.length === 1) return `za ${people[0]}`
  return `za ${people.length} ${pluralizePl(people.length, ['osobę', 'osoby', 'osób'])}`
}

const cards = computed<KpiCard[]>(() => [
  {
    id: 'total',
    label: 'Wymaga działania',
    value: props.kpis.total,
    description: pluralizePl(props.kpis.total, [
      'dokument lub sprawa',
      'dokumenty i sprawy',
      'dokumentów i spraw',
    ]),
  },
  {
    id: 'urgent',
    label: 'Termin w ciągu 2 dni',
    value: props.kpis.urgent,
    description: formatUrgentTypesCaption(props.kpis.urgentTypes),
    danger: props.kpis.urgent > 0,
  },
  {
    id: 'mentions',
    label: 'Nowe wzmianki',
    value: props.kpis.newMentions,
    description: 'w komentarzach',
  },
  {
    id: 'substitutions',
    label: 'W zastępstwie',
    value: props.kpis.substitutions,
    description: substitutionCaption(props.kpis.substitutedPeople),
  },
])
</script>

<template>
  <ul class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Podsumowanie spraw">
    <li
      v-for="card in cards"
      :key="card.id"
      :class="[MY_CENTER_CARD_CLASS, 'flex min-w-0 flex-col gap-1 p-5']"
      :data-testid="`my-center-kpi-${card.id}`"
    >
      <span class="text-xs leading-4 font-medium text-eod-muted-foreground">{{ card.label }}</span>
      <span
        :class="[
          'text-[22px] leading-7 font-semibold tabular-nums',
          card.danger ? 'text-eod-status-rejected-foreground' : 'text-eod-foreground',
        ]"
        data-testid="my-center-kpi-value"
      >
        {{ card.value }}
      </span>
      <span class="text-xs leading-4 text-eod-muted-foreground">{{ card.description }}</span>
    </li>
  </ul>
</template>
