<script setup lang="ts">
import type { Component } from 'vue'

import type { ErpTone } from '../../types'
import ErpIconTile from './ErpIconTile.vue'
import ErpStatusBadge from './ErpStatusBadge.vue'

/**
 * Wiersz listy (`<li>` – tylko wewnątrz `ErpList`): kafelek ikony, tytuł, linia meta i po
 * prawej plakietka statusu (`status`) albo własna treść w slocie `aside` (np. „PDF ↓”).
 */
withDefaults(
  defineProps<{
    title: string
    meta?: string
    tone?: ErpTone
    icon?: Component
    status?: string
    /** Kolor plakietki statusu (z mapy statusów domeny); brak – neutralny. */
    statusTone?: ErpTone
  }>(),
  { meta: undefined, tone: 'blue', icon: undefined, status: undefined, statusTone: 'neutral' },
)
</script>

<template>
  <li class="flex min-w-0 items-center gap-3" data-testid="erp-list-item">
    <ErpIconTile :tone="tone" :icon="icon" />
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="truncate text-[13px] leading-4 font-semibold text-eod-foreground">
        {{ title }}
      </span>
      <span v-if="meta" class="truncate text-xs leading-[15px] text-eod-muted-foreground">
        {{ meta }}
      </span>
    </div>
    <slot name="aside">
      <ErpStatusBadge v-if="status" :status="status" :tone="statusTone" class="shrink-0" />
    </slot>
  </li>
</template>
