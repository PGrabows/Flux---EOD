<script setup lang="ts">
import { Badge } from '@/components/ui/badge'

import { ERP_BADGE_SIZE_CLASSES, ERP_TONE_BADGE_CLASSES } from '../../styles'
import type { ErpBadgeSize, ErpTone } from '../../types'

/** Plakietka/chip portalu – np. kategoria wniosku („Urlop”) albo dopisek („Premia kwartalna”). */
withDefaults(defineProps<{ tone?: ErpTone; size?: ErpBadgeSize }>(), {
  tone: 'neutral',
  size: 'sm',
})
</script>

<template>
  <Badge
    :data-tone="tone"
    :class="[
      'h-auto rounded-full border-0 font-semibold',
      ERP_BADGE_SIZE_CLASSES[size],
      ERP_TONE_BADGE_CLASSES[tone],
    ]"
  >
    <slot />
  </Badge>
</template>
