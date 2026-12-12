<script setup lang="ts">
import { useRoute } from 'vue-router'

import { cn } from '@/lib/utils'
import { EOD_CARD_CLASS } from '@/shared/styles/eod'

import type { Process } from '../types'
import { formatProcessMeta } from '../utils/format'

defineProps<{
  processes: readonly Process[]
  selectedId: string | undefined
}>()

const route = useRoute()
</script>

<template>
  <nav aria-label="Lista procesów" :class="cn(EOD_CARD_CLASS, 'p-2.5')">
    <ul class="flex flex-col gap-1">
      <li v-for="process in processes" :key="process.id">
        <!-- Wybór w `?process=` (link do udostępnienia); podmienia wpis historii. -->
        <RouterLink
          :to="{ query: { ...route.query, process: process.id } }"
          replace
          data-testid="process-list-item"
          :aria-current="process.id === selectedId ? 'page' : undefined"
          :class="
            cn(
              'flex w-full flex-col gap-1 rounded-(--eod-radius-sm) px-3.5 py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              process.id === selectedId ? 'bg-eod-primary-soft' : 'hover:bg-eod-input',
            )
          "
        >
          <span
            :class="
              cn(
                'text-[13px] leading-4',
                process.id === selectedId
                  ? 'font-semibold text-eod-primary-text'
                  : 'font-medium text-eod-foreground',
              )
            "
          >
            {{ process.name }}
          </span>
          <span
            :class="
              cn(
                'text-xs leading-4',
                process.id === selectedId
                  ? 'text-eod-primary-text-muted'
                  : 'text-eod-muted-foreground',
              )
            "
          >
            {{ formatProcessMeta(process.steps.length, process.activeDocuments) }}
          </span>
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
