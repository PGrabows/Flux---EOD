<script setup lang="ts">
import { FileTextIcon } from '@lucide/vue'
import type { Component } from 'vue'

import { ERP_TONE_TILE_CLASSES } from '../../styles'
import type { ErpTone } from '../../types'

withDefaults(
  defineProps<{
    tone?: ErpTone
    /** `md` – 36 px (karty, KPI), `lg` – 40 px (wiersze listy wniosków). */
    size?: 'md' | 'lg'
    /** Ikona Lucide; domyślnie dokument (Figma „Icon / File” = Lucide FileText). */
    icon?: Component
  }>(),
  { tone: 'blue', size: 'md', icon: () => FileTextIcon },
)
</script>

<template>
  <!-- Dekoracja – znaczenie niesie tekst obok. -->
  <span
    :class="[
      'flex shrink-0 items-center justify-center rounded-(--eod-radius-sm)',
      size === 'lg' ? 'size-10' : 'size-9',
      ERP_TONE_TILE_CLASSES[tone],
    ]"
    :data-tone="tone"
    data-testid="erp-icon-tile"
    aria-hidden="true"
  >
    <component :is="icon" class="size-5 text-eod-primary-text" />
  </span>
</template>
