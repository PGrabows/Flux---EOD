<script setup lang="ts">
import type { ErpBadgeSize, ErpTone } from '../../types'
import ErpBadge from './ErpBadge.vue'

/**
 * Plakietka statusu. Kolor przekazuje wywołujący – z mapy statusów domeny (np.
 * `ERP_REQUEST_STATUS_TONES[status]`), nigdy z polskiej etykiety.
 */
withDefaults(
  defineProps<{
    /** Etykieta statusu, np. „Do akceptacji”. */
    status: string
    tone: ErpTone
    size?: ErpBadgeSize
  }>(),
  { size: 'sm' },
)
</script>

<template>
  <ErpBadge :tone="tone" :size="size" data-testid="erp-status-badge">
    {{ status }}
  </ErpBadge>
</template>
