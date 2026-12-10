<script setup lang="ts">
import { Skeleton } from '@/components/ui/skeleton'

import { ERP_COLUMN_CLASS, ERP_KPI_GRID_CLASS, ERP_TWO_COLUMN_CLASS } from '../../styles'

/**
 * Szkielet ładowania zakładki portalu: opcjonalny rząd KPI i dwie kolumny kart (`columns`)
 * albo jedna duża karta (`single` – lista). Przybliża układ strony, nie dokładne wysokości.
 */
withDefaults(
  defineProps<{
    /** Opis dla czytników ekranu, np. „Wczytywanie pulpitu”. */
    label: string
    kpis?: boolean
    layout?: 'columns' | 'single'
  }>(),
  { kpis: true, layout: 'columns' },
)

const SKELETON_CLASS = 'rounded-(--eod-radius-lg) bg-eod-neutral'
</script>

<template>
  <section aria-busy="true" :aria-label="label" class="flex flex-col gap-6">
    <div v-if="kpis" :class="ERP_KPI_GRID_CLASS">
      <Skeleton v-for="index in 4" :key="index" :class="[SKELETON_CLASS, 'h-[146px]']" />
    </div>
    <Skeleton v-if="layout === 'single'" :class="[SKELETON_CLASS, 'h-[546px]']" />
    <div v-else :class="ERP_TWO_COLUMN_CLASS">
      <div :class="ERP_COLUMN_CLASS">
        <Skeleton :class="[SKELETON_CLASS, 'h-[320px]']" />
        <Skeleton :class="[SKELETON_CLASS, 'h-[180px]']" />
      </div>
      <div :class="ERP_COLUMN_CLASS">
        <Skeleton :class="[SKELETON_CLASS, 'h-[220px]']" />
        <Skeleton :class="[SKELETON_CLASS, 'h-[180px]']" />
      </div>
    </div>
  </section>
</template>
