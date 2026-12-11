<script setup lang="ts">
import { Badge } from '@/components/ui/badge'

import { ATTENTION_TYPE_LABELS } from '../constants'
import { ATTENTION_TYPE_TEXT_CLASSES, ATTENTION_TYPE_TINT_CLASSES } from '../styles'
import type { AttentionType } from '../types'

defineProps<{ type: AttentionType }>()
</script>

<template>
  <Badge
    :data-type="type"
    :class="[
      'h-auto rounded-full px-2.5 py-1 text-[11px] leading-[14px] font-semibold',
      ATTENTION_TYPE_TINT_CLASSES[type],
      ATTENTION_TYPE_TEXT_CLASSES[type],
    ]"
  >
    {{ ATTENTION_TYPE_LABELS[type] }}
  </Badge>
</template>
