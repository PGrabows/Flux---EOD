<script setup lang="ts">
import { FileTextIcon } from '@lucide/vue'

import { Button } from '@/components/ui/button'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import {
  ATTENTION_TIME_TONE_CLASSES,
  ATTENTION_TYPE_TINT_CLASSES,
  MY_CENTER_BUTTON_SIZE_CLASS,
} from '../styles'
import type { AttentionRow } from '../types'
import AttentionTypeBadge from './AttentionTypeBadge.vue'

defineProps<{ row: AttentionRow }>()

const emit = defineEmits<{ open: [row: AttentionRow] }>()
</script>

<template>
  <li
    :class="[
      'flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-(--eod-radius-md) border bg-eod-surface px-4 py-3.5 lg:flex-nowrap',
      row.unread ? 'border-eod-primary-soft-border' : 'border-eod-border',
    ]"
    :data-unread="row.unread || undefined"
    data-testid="attention-item"
  >
    <!-- Kropka „nieprzeczytane”; dla przeczytanych przezroczysta, by zachować wyrównanie. -->
    <span
      :class="['size-2 shrink-0 rounded-full', row.unread ? 'bg-eod-primary' : 'bg-transparent']"
      aria-hidden="true"
      data-testid="attention-unread-dot"
    />
    <div
      :class="[
        'flex size-9 shrink-0 items-center justify-center rounded-(--eod-radius-sm)',
        ATTENTION_TYPE_TINT_CLASSES[row.type],
      ]"
      aria-hidden="true"
    >
      <FileTextIcon class="size-5 text-eod-primary-text" />
    </div>

    <div class="flex min-w-0 flex-1 basis-60 flex-col gap-0.5">
      <h3 class="text-[13px] leading-4 font-semibold text-eod-foreground">
        <span v-if="row.unread" class="sr-only">Nieprzeczytane: </span>{{ row.title }}
      </h3>
      <p class="text-xs leading-4 text-eod-muted-foreground tabular-nums">{{ row.meta }}</p>
      <p class="text-xs leading-4 text-eod-foreground">{{ row.description }}</p>
    </div>

    <div class="w-30 shrink-0">
      <span class="sr-only">Typ: </span>
      <AttentionTypeBadge :type="row.type" />
    </div>

    <div class="w-[90px] shrink-0 text-xs leading-4">
      <span class="sr-only">Kiedy: </span>
      <time
        :datetime="row.timeValue"
        :class="ATTENTION_TIME_TONE_CLASSES[row.timeTone]"
        data-testid="attention-time"
      >
        {{ row.timeLabel }}
      </time>
    </div>

    <Button
      variant="outline"
      :class="[EOD_OUTLINE_BUTTON_CLASS, MY_CENTER_BUTTON_SIZE_CLASS, 'w-[150px] shrink-0']"
      :aria-label="`Otwórz dokument ${row.title}`"
      @click="emit('open', row)"
    >
      Otwórz dokument
    </Button>
  </li>
</template>
