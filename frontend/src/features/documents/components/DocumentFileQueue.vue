<script setup lang="ts">
import { CheckIcon, CircleAlertIcon } from '@lucide/vue'
import { computed, onMounted, useId, useTemplateRef } from 'vue'

import { Button } from '@/components/ui/button'
import {
  EOD_CARD_CLASS,
  EOD_OUTLINE_BUTTON_CLASS,
  EOD_PRIMARY_BUTTON_CLASS,
} from '@/shared/styles/eod'

import type { FileTask } from '../composables/useAttachmentQueue'
import { DOCUMENT_FORM_CARD_META_CLASS, DOCUMENT_FORM_CARD_TITLE_CLASS } from '../styles'
import DocumentFormFileRow from './DocumentFormFileRow.vue'

const props = defineProps<{
  /** Np. „Zarejestrowano dokument DOC-2026-00012”. */
  title: string
  tasks: readonly FileTask[]
  isRunning: boolean
}>()

const emit = defineEmits<{ retry: []; finish: [] }>()

const titleId = useId()
const heading = useTemplateRef<HTMLHeadingElement>('heading')

// Formularz zniknął razem z klikniętym przyciskiem – fokus trafia na nowy tytuł.
onMounted(() => heading.value?.focus())

const doneCount = computed(() => props.tasks.filter(({ status }) => status === 'done').length)
const failedCount = computed(() => props.tasks.filter(({ status }) => status === 'failed').length)

const KIND_LABELS = {
  add: 'Nowy plik',
  replace: 'Nowa wersja pliku',
  delete: 'Usunięcie pliku',
} as const

const percent = (task: FileTask) => Math.round(task.progress * 100)

function statusText(task: FileTask): string {
  if (task.status === 'done') return 'Gotowe'
  if (task.status === 'failed') return 'Błąd'
  if (task.status === 'waiting') return 'Oczekuje'
  if (task.operation.kind === 'delete') return 'Usuwanie…'
  return task.progress < 1 ? `Wysyłanie ${percent(task)}%` : 'Zapisywanie…'
}
</script>

<template>
  <section
    :aria-labelledby="titleId"
    :class="[EOD_CARD_CLASS, 'flex flex-col gap-4 p-5']"
    data-testid="document-file-queue"
  >
    <div class="flex items-center gap-4">
      <h2 :id="titleId" ref="heading" tabindex="-1" :class="DOCUMENT_FORM_CARD_TITLE_CLASS">
        {{ title }}
      </h2>
      <div class="flex-1" />
      <p :class="DOCUMENT_FORM_CARD_META_CLASS" role="status" data-testid="file-queue-count">
        Pliki: {{ doneCount }} z {{ tasks.length }}
      </p>
    </div>

    <p
      v-if="!isRunning && failedCount > 0"
      role="alert"
      class="text-[13px] leading-5 text-eod-foreground"
    >
      Dane dokumentu są zapisane, ale część operacji na plikach się nie udała. Możesz je ponowić
      albo przejść do dokumentu i dodać pliki później, edytując go.
    </p>
    <p v-else class="text-[13px] leading-5 text-eod-muted-foreground">
      Nie zamykaj tej strony, dopóki pliki się wysyłają.
    </p>

    <ul class="flex flex-col gap-2" aria-label="Pliki">
      <DocumentFormFileRow
        v-for="task in tasks"
        :key="`${task.operation.kind}-${task.operation.id}`"
        :file-name="task.operation.fileName"
        :meta="KIND_LABELS[task.operation.kind]"
        :data-status="task.status"
        data-testid="file-task"
      >
        <template #details>
          <span
            v-if="task.error"
            class="text-xs leading-4 font-medium text-eod-status-rejected-foreground"
          >
            {{ task.error }}
          </span>
          <span
            v-else-if="task.status === 'running' && task.operation.kind !== 'delete'"
            role="progressbar"
            :aria-label="`Wysyłanie ${task.operation.fileName}`"
            :aria-valuenow="percent(task)"
            aria-valuemin="0"
            aria-valuemax="100"
            class="mt-1 block h-1.5 overflow-hidden rounded-full bg-eod-border"
          >
            <span
              class="block h-full rounded-full bg-eod-primary transition-[width]"
              :style="{ width: `${percent(task)}%` }"
            />
          </span>
        </template>
        <span
          :class="[
            'flex shrink-0 items-center gap-1 text-[11px] leading-[13px] font-medium',
            task.status === 'done'
              ? 'text-eod-status-approved-foreground'
              : task.status === 'failed'
                ? 'text-eod-status-rejected-foreground'
                : 'text-eod-muted-foreground',
          ]"
        >
          <CheckIcon v-if="task.status === 'done'" class="size-3" aria-hidden="true" />
          <CircleAlertIcon v-else-if="task.status === 'failed'" class="size-3" aria-hidden="true" />
          {{ statusText(task) }}
        </span>
      </DocumentFormFileRow>
    </ul>

    <div v-if="!isRunning && failedCount > 0" class="flex flex-wrap justify-end gap-2">
      <Button
        type="button"
        variant="outline"
        :class="EOD_OUTLINE_BUTTON_CLASS"
        @click="emit('finish')"
      >
        Przejdź do dokumentu
      </Button>
      <Button type="button" :class="EOD_PRIMARY_BUTTON_CLASS" @click="emit('retry')">
        Ponów nieudane
      </Button>
    </div>
  </section>
</template>
