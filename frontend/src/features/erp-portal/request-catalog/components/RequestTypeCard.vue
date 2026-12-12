<script setup lang="ts">
import { ArrowRightIcon } from '@lucide/vue'
import { useId } from 'vue'

import { EOD_CARD_CLASS } from '@/shared/styles/eod'

import { ErpIconTile } from '../../components/ui'
import type { RequestCatalogCard } from '../types'

/**
 * Karta rodzaju wniosku (Figma „Request Type Card”). Cała karta to jeden link do formularza;
 * nazwa dostępna = tytuł, opis i ścieżka obsługi – opis linku.
 */
defineProps<{ card: RequestCatalogCard }>()

const id = useId()
</script>

<template>
  <li class="flex">
    <RouterLink
      :to="card.to"
      :aria-labelledby="`${id}-title`"
      :aria-describedby="`${id}-description ${id}-process`"
      :class="[
        EOD_CARD_CLASS,
        'group flex w-full flex-col gap-3.5 p-5 transition-colors outline-none hover:border-eod-primary-soft-border hover:bg-eod-input focus-visible:border-eod-primary-soft-border focus-visible:ring-3 focus-visible:ring-ring/50',
      ]"
      :data-type="card.type"
      data-testid="request-type-card"
    >
      <span class="flex items-center justify-between">
        <ErpIconTile :tone="card.tone" size="lg" />
        <ArrowRightIcon
          class="size-3.5 text-eod-primary-text transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </span>
      <span class="flex flex-col gap-1">
        <span :id="`${id}-title`" class="text-sm leading-[17px] font-semibold text-eod-foreground">
          {{ card.title }}
        </span>
        <span :id="`${id}-description`" class="text-xs leading-[15px] text-eod-muted-foreground">
          {{ card.description }}
        </span>
      </span>
      <span
        :id="`${id}-process`"
        class="text-[11px] leading-[13px] font-medium text-eod-muted-foreground"
      >
        {{ card.processLabel }}
      </span>
    </RouterLink>
  </li>
</template>
