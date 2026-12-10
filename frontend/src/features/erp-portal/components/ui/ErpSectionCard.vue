<script setup lang="ts">
import { useId } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

import { EOD_CARD_CLASS, EOD_LINK_CLASS } from '@/shared/styles/eod'

import { ERP_CARD_TITLE_CLASS } from '../../styles'

/**
 * Karta sekcji portalu: tytuł (h2 – pod h1 strony), opcjonalna akcja „… →” po prawej i treść
 * (lista, tabela, wykres). Akcja: `actionTo` – link trasy, sama etykieta – przycisk
 * emitujący `action`. Slot `header-aside` zastępuje akcję.
 */
withDefaults(
  defineProps<{
    title: string
    /** Etykieta akcji bez strzałki, np. „Zobacz wszystkie”. */
    actionLabel?: string
    actionTo?: RouteLocationRaw
  }>(),
  { actionLabel: undefined, actionTo: undefined },
)

const emit = defineEmits<{ action: [] }>()

const titleId = useId()
</script>

<template>
  <section
    :aria-labelledby="titleId"
    :class="[EOD_CARD_CLASS, 'flex min-w-0 flex-col gap-3.5 p-5']"
    data-testid="erp-section-card"
  >
    <div class="flex min-w-0 items-center justify-between gap-3">
      <h2 :id="titleId" :class="ERP_CARD_TITLE_CLASS">
        {{ title }}
      </h2>
      <slot name="header-aside">
        <template v-if="actionLabel">
          <RouterLink
            v-if="actionTo"
            :to="actionTo"
            :class="[EOD_LINK_CLASS, 'shrink-0 whitespace-nowrap']"
            data-testid="erp-section-action"
          >
            {{ actionLabel }} <span aria-hidden="true">→</span>
          </RouterLink>
          <button
            v-else
            type="button"
            :class="[EOD_LINK_CLASS, 'shrink-0 cursor-pointer whitespace-nowrap']"
            data-testid="erp-section-action"
            @click="emit('action')"
          >
            {{ actionLabel }} <span aria-hidden="true">→</span>
          </button>
        </template>
      </slot>
    </div>
    <slot />
  </section>
</template>
