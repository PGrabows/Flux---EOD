<script setup lang="ts">
import { DOCUMENT_EMPTY_CLASS } from '../styles'
import type { DocumentHistoryEntry } from '../types'
import { formatDateTimeShort } from '../utils/format'

/** Wpisy od najnowszego; pierwszy jest wyróżniony kropką w kolorze akcentu. */
defineProps<{ entries: readonly DocumentHistoryEntry[] }>()
</script>

<template>
  <ol v-if="entries.length > 0" class="flex flex-col gap-3.5" aria-label="Historia dokumentu">
    <li
      v-for="(entry, index) in entries"
      :key="entry.id"
      class="flex items-start gap-2.5"
      data-testid="document-history-entry"
    >
      <span
        :class="[
          'mt-1 size-2 shrink-0 rounded-full',
          index === 0 ? 'bg-eod-primary' : 'bg-eod-disabled',
        ]"
        aria-hidden="true"
      />
      <div class="flex min-w-0 flex-1 flex-col gap-0.5">
        <p class="text-xs leading-[15px] font-semibold break-words text-eod-foreground">
          {{ entry.text }}
        </p>
        <p class="text-[11px] leading-[13px] text-eod-muted-foreground">
          {{ entry.actor }} ·
          <time :datetime="entry.at">{{ formatDateTimeShort(entry.at) }}</time>
        </p>
        <p
          v-if="entry.note"
          class="mt-1 border-l-2 border-eod-border pl-2 text-xs leading-[15px] break-words whitespace-pre-line text-eod-foreground"
          data-testid="document-history-note"
        >
          {{ entry.note }}
        </p>
      </div>
    </li>
  </ol>
  <p v-else :class="DOCUMENT_EMPTY_CLASS">Brak wpisów historii.</p>
</template>
