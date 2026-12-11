<script setup lang="ts">
import { CheckIcon, PlusIcon, UploadIcon, XIcon } from '@lucide/vue'
import { useDropZone } from '@vueuse/core'
import { computed, useId, useTemplateRef } from 'vue'
import { toast } from 'vue-sonner'

import { Button } from '@/components/ui/button'
import { pluralizePl } from '@/lib/format'
import { EOD_CARD_CLASS, EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import iconFileUrl from '../assets/icon-file.svg'
import { ATTACHMENT_TYPE_LABELS } from '../constants'
import { MAX_ATTACHMENTS } from '../schemas'
import { DOCUMENT_FORM_CARD_META_CLASS, DOCUMENT_FORM_CARD_TITLE_CLASS } from '../styles'
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_HINT,
  validateAttachmentFile,
} from '../utils/attachmentValidation'
import type { AttachmentDraft } from '../utils/documentCreate'
import { formatFileSize } from '../utils/format'
import DocumentMaskIcon from './DocumentMaskIcon.vue'

const attachments = defineModel<AttachmentDraft[]>({ required: true })

const titleId = useId()
const hintId = useId()

const dropZone = useTemplateRef<HTMLElement>('dropZone')
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const pickButton = useTemplateRef<{ $el: HTMLElement }>('pickButton')

/** Dodaje poprawne pliki (tylko metadane – Z3); odrzucone zgłasza komunikatem. */
function addFiles(files: Iterable<File>) {
  const next = [...attachments.value]
  for (const file of files) {
    if (next.length >= MAX_ATTACHMENTS) {
      toast.error(`Można dodać maksymalnie ${MAX_ATTACHMENTS} załączników.`)
      break
    }
    const result = validateAttachmentFile(file)
    if (!result.ok) {
      toast.error(`${file.name}: ${result.message}`)
      continue
    }
    next.push({
      id: `att-${crypto.randomUUID()}`,
      fileName: file.name,
      mimeType: result.mimeType,
      sizeBytes: file.size,
    })
  }
  attachments.value = next
}

const { isOverDropZone } = useDropZone(dropZone, {
  onDrop: (files) => addFiles(files ?? []),
})

function onFileInputChange(event: Event) {
  const input = event.target as HTMLInputElement
  addFiles(Array.from(input.files ?? []))
  // Ponowny wybór tego samego pliku po usunięciu też wywoła `change`.
  input.value = ''
}

function remove(id: string) {
  attachments.value = attachments.value.filter((attachment) => attachment.id !== id)
  // Usunięty przycisk znika – fokus wraca do „Wybierz pliki”.
  pickButton.value?.$el.focus()
}

const countLabel = computed(() => {
  const count = attachments.value.length
  return `${count} ${pluralizePl(count, ['plik', 'pliki', 'plików'])}`
})

const meta = (attachment: AttachmentDraft) =>
  `${ATTACHMENT_TYPE_LABELS[attachment.mimeType]} · ${formatFileSize(attachment.sizeBytes)} · przed chwilą`
</script>

<template>
  <section
    :aria-labelledby="titleId"
    :class="[EOD_CARD_CLASS, 'flex flex-col gap-4 p-5']"
    data-testid="form-section-attachments"
  >
    <div class="flex items-center gap-4">
      <h2 :id="titleId" tabindex="-1" data-section-title :class="DOCUMENT_FORM_CARD_TITLE_CLASS">
        Załączniki
      </h2>
      <div class="flex-1" />
      <p :class="DOCUMENT_FORM_CARD_META_CLASS" data-testid="attachments-count">
        {{ countLabel }}
      </p>
    </div>

    <div
      ref="dropZone"
      :class="[
        'flex flex-col items-center gap-3 rounded-(--eod-radius-md) border-[1.5px] border-dashed border-eod-primary-muted p-6 text-center transition-colors',
        isOverDropZone ? 'bg-eod-primary-soft' : 'bg-eod-input',
      ]"
      data-testid="attachments-dropzone"
    >
      <span
        class="flex size-11 items-center justify-center rounded-(--eod-radius-md) bg-eod-primary-soft text-eod-primary-text"
        aria-hidden="true"
      >
        <UploadIcon :size="14" :stroke-width="2" absolute-stroke-width class="size-3.5" />
      </span>
      <div class="flex flex-col gap-1">
        <p class="text-sm leading-[17px] font-semibold text-eod-foreground">
          Przeciągnij i upuść pliki tutaj
        </p>
        <p :id="hintId" class="text-xs leading-4 text-eod-muted-foreground">
          {{ ATTACHMENT_HINT }}
        </p>
      </div>
      <Button
        ref="pickButton"
        type="button"
        variant="outline"
        :class="EOD_OUTLINE_BUTTON_CLASS"
        :aria-describedby="hintId"
        @click="fileInput?.click()"
      >
        <PlusIcon class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
        Wybierz pliki
      </Button>
      <!-- Natywne okno wyboru plików; widoczny i dostępny z klawiatury jest przycisk powyżej. -->
      <input
        ref="fileInput"
        type="file"
        multiple
        :accept="ATTACHMENT_ACCEPT"
        class="hidden"
        tabindex="-1"
        aria-hidden="true"
        data-testid="attachments-input"
        @change="onFileInputChange"
      />
    </div>

    <ul v-if="attachments.length > 0" class="flex flex-col gap-2" aria-label="Dodane pliki">
      <li
        v-for="attachment in attachments"
        :key="attachment.id"
        class="flex items-center gap-3 rounded-(--eod-radius-md) border border-eod-border bg-eod-surface px-3 py-2.5"
        data-testid="form-attachment"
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
            {{ meta(attachment) }}
          </span>
        </div>
        <div class="flex-1" />
        <span
          class="flex shrink-0 items-center gap-1 text-[11px] leading-[13px] font-medium text-eod-status-approved-foreground"
        >
          <CheckIcon
            :size="12"
            :stroke-width="2"
            absolute-stroke-width
            class="size-3"
            aria-hidden="true"
          />
          Dodano
        </span>
        <button
          type="button"
          class="flex size-7 shrink-0 items-center justify-center rounded-(--eod-radius-xs) border border-eod-border text-eod-muted-foreground outline-none hover:bg-eod-input hover:text-eod-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          :aria-label="`Usuń ${attachment.fileName}`"
          @click="remove(attachment.id)"
        >
          <XIcon
            :size="14"
            :stroke-width="2"
            absolute-stroke-width
            class="size-3.5"
            aria-hidden="true"
          />
        </button>
      </li>
    </ul>
  </section>
</template>
