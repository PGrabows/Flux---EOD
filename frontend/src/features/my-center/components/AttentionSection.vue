<script setup lang="ts">
import { useId } from 'vue'

import type { AttentionRow } from '../types'
import AttentionItemRow from './AttentionItemRow.vue'

defineProps<{
  title: string
  rows: readonly AttentionRow[]
}>()

const emit = defineEmits<{ open: [row: AttentionRow] }>()

const titleId = useId()
</script>

<template>
  <section :aria-labelledby="titleId" class="flex flex-col gap-2.5">
    <div class="flex items-center gap-2">
      <h2 :id="titleId" class="text-sm leading-[18px] font-semibold text-eod-foreground">
        {{ title }}
      </h2>
      <span class="text-xs leading-4 font-medium text-eod-muted-foreground tabular-nums">
        <span class="sr-only">liczba spraw: </span>{{ rows.length }}
      </span>
    </div>
    <ul class="flex flex-col gap-2.5" :aria-labelledby="titleId">
      <AttentionItemRow
        v-for="row in rows"
        :key="row.id"
        :row="row"
        @open="(item) => emit('open', item)"
      />
    </ul>
  </section>
</template>
