<script setup lang="ts">
import { CheckIcon, PlusIcon, UploadIcon, XIcon } from '@lucide/vue'
import { useDropZone } from '@vueuse/core'
import { computed, ref, useId, useTemplateRef } from 'vue'
import { toast } from 'vue-sonner'

import { Button } from '@/components/ui/button'
import { pluralizePl } from '@/lib/format'
import { EOD_CARD_CLASS, EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import { ATTACHMENT_TYPE_LABELS } from '../constants'
import { MAX_ATTACHMENTS } from '../schemas'
import { DOCUMENT_FORM_CARD_META_CLASS, DOCUMENT_FORM_CARD_TITLE_CLASS } from '../styles'
import type { DocumentAttachment } from '../types'
import {
  ATTACHMENT_ACCEPT,
  ATTACHMENT_HINT,
  validateAttachmentFile,
} from '../utils/attachmentValidation'
import type { AttachmentDraft } from '../utils/documentCreate'
import { formatFileSize } from '../utils/format'
import DocumentFormFileRow from './DocumentFormFileRow.vue'

const props = withDefaults(
  defineProps<{
    /** Pliki zapisane już w dokumencie (edycja). */
    existing?: readonly DocumentAttachment[]
  }>(),
  { existing: () => [] },
)

/** Nowe pliki – wysyłane po zapisaniu danych dokumentu. */
const attachments = defineModel<AttachmentDraft[]>({ required: true })
/** Id zapisanych plików do usunięcia. */
const removed = defineModel<string[]>('removed', { default: () => [] })
/** Nowe wersje zapisanych plików (id pliku → wybrany plik). */
const replaced = defineModel<Record<string, AttachmentDraft>>('replaced', { default: () => ({}) })

const titleId = useId()
const hintId = useId()

const dropZone = useTemplateRef<HTMLElement>('dropZone')
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')
const replaceInput = useTemplateRef<HTMLInputElement>('replaceInput')
const pickButton = useTemplateRef<{ $el: HTMLElement }>('pickButton')

/** Liczba plików po zapisaniu. */
const totalCount = computed(
  () => props.existing.length - removed.value.length + attachments.value.length,
)

/** Poprawny plik; odrzucony zgłasza komunikatem. */
function toDraft(file: File): AttachmentDraft | null {
  const result = validateAttachmentFile(file)
  if (!result.ok) {
    toast.error(`${file.name}: ${result.message}`)
    return null
  }
  return {
    id: `att-${crypto.randomUUID()}`,
    file,
    fileName: file.name,
    mimeType: result.mimeType,
    sizeBytes: file.size,
  }
}

function addFiles(files: Iterable<File>) {
  const next = [...attachments.value]
  const limit = MAX_ATTACHMENTS - (totalCount.value - attachments.value.length)
  for (const file of files) {
    if (next.length >= limit) {
      toast.error(`Dokument może mieć maksymalnie ${MAX_ATTACHMENTS} załączników.`)
      break
    }
    const draft = toDraft(file)
    if (draft) next.push(draft)
  }
  attachments.value = next
}

const { isOverDropZone } = useDropZone(dropZone, {
  onDrop: (files) => addFiles(files ?? []),
})

/** Wybrane pliki; wyczyszczone pole pozwala wybrać ten sam plik ponownie. */
function takeFiles(event: Event): File[] {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  return files
}

function remove(id: string) {
  attachments.value = attachments.value.filter((attachment) => attachment.id !== id)
  // Usunięty przycisk znika – fokus wraca do „Wybierz pliki”.
  pickButton.value?.$el.focus()
}

const isRemoved = (id: string) => removed.value.includes(id)

function toggleRemoved(id: string) {
  if (isRemoved(id)) {
    if (totalCount.value >= MAX_ATTACHMENTS) {
      toast.error(`Dokument może mieć maksymalnie ${MAX_ATTACHMENTS} załączników.`)
      return
    }
    removed.value = removed.value.filter((item) => item !== id)
  } else {
    undoReplace(id)
    removed.value = [...removed.value, id]
  }
}

const replacingId = ref<string | null>(null)

function pickReplacement(id: string) {
  replacingId.value = id
  replaceInput.value?.click()
}

function onReplacementPicked(event: Event) {
  const [file] = takeFiles(event)
  const draft = file && toDraft(file)
  if (draft && replacingId.value) {
    replaced.value = { ...replaced.value, [replacingId.value]: draft }
  }
}

function undoReplace(id: string) {
  replaced.value = Object.fromEntries(Object.entries(replaced.value).filter(([key]) => key !== id))
}

const countLabel = computed(
  () => `${totalCount.value} ${pluralizePl(totalCount.value, ['plik', 'pliki', 'plików'])}`,
)

const meta = ({ mimeType, sizeBytes }: Pick<AttachmentDraft, 'mimeType' | 'sizeBytes'>) =>
  `${ATTACHMENT_TYPE_LABELS[mimeType]} · ${formatFileSize(sizeBytes)}`

function existingMeta(attachment: DocumentAttachment): string {
  if (isRemoved(attachment.id)) return 'Zostanie usunięty po zapisaniu'
  const replacement = replaced.value[attachment.id]
  if (replacement) return `Po zapisaniu nowa wersja: ${replacement.fileName}`
  return meta(attachment)
}

const TEXT_BUTTON_CLASS =
  'shrink-0 rounded-(--eod-radius-xs) border border-eod-border px-2.5 py-1.5 text-xs leading-4 font-medium text-eod-foreground outline-none hover:bg-eod-input focus-visible:ring-3 focus-visible:ring-ring/50'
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

    <template v-if="existing.length > 0">
      <ul class="flex flex-col gap-2" aria-label="Zapisane pliki">
        <DocumentFormFileRow
          v-for="attachment in existing"
          :key="attachment.id"
          :file-name="attachment.fileName"
          :meta="existingMeta(attachment)"
          :struck="isRemoved(attachment.id)"
          data-testid="existing-attachment"
        >
          <button
            v-if="replaced[attachment.id]"
            type="button"
            :class="TEXT_BUTTON_CLASS"
            :aria-label="`Cofnij zamianę ${attachment.fileName}`"
            @click="undoReplace(attachment.id)"
          >
            Cofnij zamianę
          </button>
          <button
            v-else-if="!isRemoved(attachment.id)"
            type="button"
            :class="TEXT_BUTTON_CLASS"
            :aria-label="`Zamień ${attachment.fileName}`"
            @click="pickReplacement(attachment.id)"
          >
            Zamień
          </button>
          <button
            type="button"
            :class="TEXT_BUTTON_CLASS"
            :aria-label="`${isRemoved(attachment.id) ? 'Przywróć' : 'Usuń'} ${attachment.fileName}`"
            @click="toggleRemoved(attachment.id)"
          >
            {{ isRemoved(attachment.id) ? 'Przywróć' : 'Usuń' }}
          </button>
        </DocumentFormFileRow>
      </ul>
      <input
        ref="replaceInput"
        type="file"
        :accept="ATTACHMENT_ACCEPT"
        class="hidden"
        tabindex="-1"
        aria-hidden="true"
        data-testid="replace-input"
        @change="onReplacementPicked"
      />
    </template>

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
        @change="addFiles(takeFiles($event))"
      />
    </div>

    <ul v-if="attachments.length > 0" class="flex flex-col gap-2" aria-label="Dodane pliki">
      <DocumentFormFileRow
        v-for="attachment in attachments"
        :key="attachment.id"
        :file-name="attachment.fileName"
        :meta="meta(attachment)"
        data-testid="form-attachment"
      >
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
          Do wysłania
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
      </DocumentFormFileRow>
    </ul>
  </section>
</template>
