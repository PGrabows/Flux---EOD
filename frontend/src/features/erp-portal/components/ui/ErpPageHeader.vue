<script setup lang="ts">
import { PlusIcon } from '@lucide/vue'
import type { RouteLocationRaw } from 'vue-router'

import { Button } from '@/components/ui/button'
import { EOD_PRIMARY_BUTTON_CLASS } from '@/shared/styles/eod'

withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    /** Etykieta przycisku głównego (z ikoną „+”); brak – bez przycisku. */
    actionLabel?: string
    /** Cel przycisku jako link; bez `actionTo` przycisk emituje `action`. */
    actionTo?: RouteLocationRaw
  }>(),
  { subtitle: undefined, actionLabel: undefined, actionTo: undefined },
)

const emit = defineEmits<{ action: [] }>()

// Figma: przycisk 38 px – prymityw ma 1 px przezroczystej ramki, więc padding pionowy 10 px.
const ACTION_CLASS = [EOD_PRIMARY_BUTTON_CLASS, 'py-2.5']
</script>

<template>
  <header class="flex flex-wrap items-center justify-between gap-4">
    <div class="flex min-w-0 flex-col gap-1">
      <h1 class="text-[28px] leading-[34px] font-bold text-eod-foreground">{{ title }}</h1>
      <p v-if="subtitle" class="text-[13px] leading-4 text-eod-muted-foreground">
        {{ subtitle }}
      </p>
    </div>

    <!-- Slot `actions` zastępuje domyślny przycisk (np. kilka akcji). -->
    <slot name="actions">
      <template v-if="actionLabel">
        <Button v-if="actionTo" as-child :class="ACTION_CLASS">
          <RouterLink :to="actionTo" data-testid="erp-page-action">
            <PlusIcon class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
            {{ actionLabel }}
          </RouterLink>
        </Button>
        <Button
          v-else
          type="button"
          :class="ACTION_CLASS"
          data-testid="erp-page-action"
          @click="emit('action')"
        >
          <PlusIcon class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
          {{ actionLabel }}
        </Button>
      </template>
    </slot>
  </header>
</template>
