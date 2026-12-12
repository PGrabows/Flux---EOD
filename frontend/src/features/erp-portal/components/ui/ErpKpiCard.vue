<script setup lang="ts">
import type { Component } from 'vue'

import { EOD_CARD_CLASS } from '@/shared/styles/eod'

import type { ErpTone } from '../../types'
import ErpIconTile from './ErpIconTile.vue'

withDefaults(
  defineProps<{
    label: string
    value: string
    description?: string
    tone?: ErpTone
    icon?: Component
  }>(),
  { description: undefined, tone: 'blue', icon: undefined },
)
</script>

<template>
  <div :class="[EOD_CARD_CLASS, 'flex h-full min-w-0 flex-col gap-3 p-5']" data-testid="erp-kpi">
    <div class="flex min-w-0 items-center gap-2.5">
      <ErpIconTile :tone="tone" :icon="icon" />
      <span class="min-w-0 text-[13px] leading-4 font-medium text-eod-muted-foreground">
        {{ label }}
      </span>
    </div>
    <span
      class="text-[26px] leading-[31px] font-semibold break-words text-eod-foreground tabular-nums"
      data-testid="erp-kpi-value"
    >
      {{ value }}
    </span>
    <span v-if="description" class="text-xs leading-[15px] text-eod-muted-foreground">
      {{ description }}
    </span>
  </div>
</template>
