<script setup lang="ts">
import { FileTextIcon, PlusIcon, UploadIcon, XIcon } from '@lucide/vue'
import { computed, nextTick, ref, useAttrs, useId, useTemplateRef } from 'vue'

import { Button } from '@/components/ui/button'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import { ERP_FORM_ERROR_CLASS } from '../styles'
import {
  addErpUploadFiles,
  describeErpUploadRejection,
  ERP_UPLOAD_ACCEPT,
  ERP_UPLOAD_HINT,
  type ErpUploadRejected,
  formatErpFileSize,
} from '../utils/files'

defineOptions({ inheritAttrs: false })

/**
 * Strefa uploadu (Figma: „Dokument potwierdzający”, „Zdjęcia i dokumenty”): przeciągnij
 * i upuść albo „Wybierz pliki”, kontrola typu/rozmiaru/duplikatów (`utils/files.ts`), lista
 * wybranych plików z usuwaniem. Odrzucone pliki – komunikat pod strefą; błąd pola (`error`) –
 * komunikat pod listą, powiązany z przyciskiem przez `aria-describedby` (`aria-invalid`
 * ustawiany automatycznie). `id` i atrybuty aria trafiają na przycisk „Wybierz pliki”
 * (fokus pierwszego błędu); `labelledby` – etykieta pola dołączana do nazwy przycisku. Po
 * usunięciu pliku fokus przechodzi na sąsiedni „×” albo „Wybierz pliki”.
 */
const props = withDefaults(
  defineProps<{
    id?: string
    modelValue: readonly File[]
    disabled?: boolean
    error?: string
    /** `id` etykiety pola (np. ukrytej etykiety `ErpFormField`) – część nazwy przycisku. */
    labelledby?: string
  }>(),
  { id: undefined, disabled: false, error: undefined, labelledby: undefined },
)

const emit = defineEmits<{ 'update:modelValue': [files: File[]]; blur: [] }>()

const attrs = useAttrs()
const root = useTemplateRef<HTMLElement>('root')
const input = useTemplateRef<HTMLInputElement>('input')
const hintId = useId()
const rejectedId = useId()
const errorId = useId()
const pickTextId = useId()
const dragging = ref(false)
const rejected = ref<ErpUploadRejected[]>([])

function addFiles(incoming: Iterable<File>) {
  const result = addErpUploadFiles(props.modelValue, incoming)
  rejected.value = result.rejected
  if (result.files.length !== props.modelValue.length) emit('update:modelValue', result.files)
  emit('blur')
}

function onInputChange(event: Event) {
  const target = event.target as HTMLInputElement
  addFiles(Array.from(target.files ?? []))
  // Ten sam plik można wybrać ponownie po usunięciu.
  target.value = ''
}

function onDragOver(event: DragEvent) {
  if (props.disabled) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
  dragging.value = true
}

function onDrop(event: DragEvent) {
  event.preventDefault()
  dragging.value = false
  if (props.disabled) return
  addFiles(Array.from(event.dataTransfer?.files ?? []))
}

const describedby = computed(
  () =>
    [
      hintId,
      attrs['aria-describedby'],
      rejected.value.length ? rejectedId : '',
      props.error ? errorId : '',
    ]
      .filter(Boolean)
      .join(' ') || undefined,
)

async function remove(index: number) {
  rejected.value = []
  emit(
    'update:modelValue',
    props.modelValue.filter((_, i) => i !== index),
  )
  // Fokus nie może zniknąć razem z przyciskiem: następny „×”, poprzedni, a gdy brak – „Wybierz pliki”.
  await nextTick()
  const buttons = root.value?.querySelectorAll<HTMLElement>('[data-file-remove]') ?? []
  const next =
    buttons[Math.min(index, buttons.length - 1)] ??
    root.value?.querySelector<HTMLElement>('[data-testid="erp-file-pick"]')
  next?.focus()
}
</script>

<template>
  <div ref="root" class="flex flex-col gap-1.5">
    <div class="flex flex-col gap-3">
      <div
        :class="[
          'flex flex-col items-center justify-center gap-2.5 rounded-(--eod-radius-md) border-[1.5px] border-dashed bg-eod-input p-6 text-center transition-colors',
          dragging ? 'border-eod-primary bg-eod-primary-soft' : 'border-eod-primary-muted',
        ]"
        data-testid="erp-file-dropzone"
        @dragenter.prevent="onDragOver"
        @dragover="onDragOver"
        @dragleave="dragging = false"
        @drop="onDrop"
      >
        <span
          class="flex size-11 items-center justify-center rounded-(--eod-radius-md) bg-eod-primary-soft text-eod-primary-text"
          aria-hidden="true"
        >
          <UploadIcon class="size-3.5" :stroke-width="2" />
        </span>
        <p class="text-sm leading-[17px] font-semibold text-eod-foreground">
          Przeciągnij i upuść pliki tutaj
        </p>
        <p :id="hintId" class="text-xs leading-[15px] text-eod-muted-foreground">
          {{ ERP_UPLOAD_HINT }}
        </p>
        <Button
          :id="id"
          v-bind="$attrs"
          type="button"
          variant="outline"
          :class="EOD_OUTLINE_BUTTON_CLASS"
          :disabled="disabled"
          :aria-describedby="describedby"
          :aria-invalid="error ? 'true' : $attrs['aria-invalid']"
          :aria-labelledby="labelledby ? `${labelledby} ${pickTextId}` : undefined"
          data-testid="erp-file-pick"
          @click="input?.click()"
        >
          <PlusIcon class="size-3.5" :stroke-width="2" aria-hidden="true" />
          <span :id="pickTextId">Wybierz pliki</span>
        </Button>
        <input
          ref="input"
          type="file"
          multiple
          :accept="ERP_UPLOAD_ACCEPT"
          class="sr-only"
          tabindex="-1"
          aria-hidden="true"
          data-testid="erp-file-input"
          @change="onInputChange"
        />
      </div>

      <ul
        v-if="rejected.length"
        :id="rejectedId"
        role="alert"
        :class="[ERP_FORM_ERROR_CLASS, 'flex flex-col gap-1']"
        data-testid="erp-file-rejected"
      >
        <li v-for="item in rejected" :key="`${item.name}-${item.reason}`">
          Nie dodano: {{ describeErpUploadRejection(item) }}
        </li>
      </ul>

      <ul v-if="modelValue.length" class="flex flex-col gap-2" aria-label="Wybrane pliki">
        <li
          v-for="(file, index) in modelValue"
          :key="`${file.name}-${file.size}-${file.lastModified}`"
          class="flex items-center gap-3 rounded-(--eod-radius-sm) border border-eod-border px-3 py-2"
          data-testid="erp-file-item"
        >
          <FileTextIcon class="size-4 shrink-0 text-eod-primary-text" aria-hidden="true" />
          <span
            class="min-w-0 flex-1 truncate text-[13px] leading-4 font-medium text-eod-foreground"
          >
            {{ file.name }}
          </span>
          <span class="shrink-0 text-xs leading-4 text-eod-muted-foreground tabular-nums">
            {{ formatErpFileSize(file.size) }}
          </span>
          <button
            type="button"
            class="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-(--eod-radius-xs) text-eod-muted-foreground outline-none hover:bg-eod-neutral hover:text-eod-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed"
            :aria-label="`Usuń plik ${file.name}`"
            :disabled="disabled"
            data-file-remove
            @click="remove(index)"
          >
            <XIcon class="size-3.5" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </div>

    <p v-if="error" :id="errorId" :class="ERP_FORM_ERROR_CLASS" data-testid="erp-form-error">
      {{ error }}
    </p>
  </div>
</template>
