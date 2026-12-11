<script setup lang="ts">
import { ArrowDownToLineIcon } from '@lucide/vue'

import iconFileUrl from '../assets/icon-file.svg'
import { ATTACHMENT_TYPE_LABELS } from '../constants'
import { DOCUMENT_EMPTY_CLASS } from '../styles'
import type { DocumentAttachment } from '../types'
import { formatDateLong, formatFileSize } from '../utils/format'
import DocumentMaskIcon from './DocumentMaskIcon.vue'

defineProps<{
  attachments: readonly DocumentAttachment[]
  /** Tylko UX – pobranie autoryzuje serwer. */
  canDownload: boolean
}>()

const emit = defineEmits<{ download: [attachment: DocumentAttachment] }>()

function attachmentMeta(attachment: DocumentAttachment): string {
  return [
    ATTACHMENT_TYPE_LABELS[attachment.mimeType],
    formatFileSize(attachment.sizeBytes),
    `${attachment.uploadedBy}, ${formatDateLong(attachment.uploadedAt)}`,
  ].join(' · ')
}
</script>

<template>
  <ul v-if="attachments.length > 0" class="flex flex-col gap-2" aria-label="Załączniki">
    <li
      v-for="attachment in attachments"
      :key="attachment.id"
      class="flex items-center gap-3 rounded-(--eod-radius-md) border border-eod-border bg-eod-surface px-3 py-2.5"
      data-testid="document-attachment"
    >
      <span
        class="flex size-9 shrink-0 items-center justify-center rounded-(--eod-radius-sm) bg-eod-primary-soft"
        aria-hidden="true"
      >
        <DocumentMaskIcon
          :src="iconFileUrl"
          :width="12.5"
          :height="15.5"
          class="bg-eod-primary-text"
        />
      </span>
      <div class="flex min-w-0 flex-col gap-0.5">
        <span
          class="truncate text-[13px] leading-4 font-semibold text-eod-foreground"
          :title="attachment.fileName"
        >
          {{ attachment.fileName }}
        </span>
        <span class="text-[11px] leading-[13px] text-eod-muted-foreground">
          {{ attachmentMeta(attachment) }}
        </span>
      </div>
      <div class="flex-1" />
      <button
        v-if="canDownload"
        type="button"
        class="flex size-8 shrink-0 items-center justify-center rounded-(--eod-radius-xs) border border-eod-border text-eod-primary-text outline-none hover:bg-eod-input focus-visible:ring-3 focus-visible:ring-ring/50"
        :aria-label="`Pobierz ${attachment.fileName}`"
        @click="emit('download', attachment)"
      >
        <ArrowDownToLineIcon
          class="size-3.5"
          :size="14"
          :stroke-width="2"
          absolute-stroke-width
          aria-hidden="true"
        />
      </button>
    </li>
  </ul>
  <p v-else :class="DOCUMENT_EMPTY_CLASS">Brak załączników.</p>
</template>
