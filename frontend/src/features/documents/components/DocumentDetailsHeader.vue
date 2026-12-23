<script setup lang="ts">
import { ArrowDownToLineIcon, CheckIcon, PencilIcon, XIcon } from '@lucide/vue'
import { useTemplateRef } from 'vue'

import { Button } from '@/components/ui/button'
import { EOD_OUTLINE_BUTTON_CLASS, EOD_PRIMARY_BUTTON_CLASS } from '@/shared/styles/eod'

import type { DocumentDetails } from '../types'
import { formatDateTimeLong } from '../utils/format'
import DocumentStatusBadge from './DocumentStatusBadge.vue'
import DocumentTypeBadge from './DocumentTypeBadge.vue'

defineProps<{
  document: Pick<DocumentDetails, 'id' | 'title' | 'type' | 'status' | 'registeredDateTime'>
  /**
   * Widoczność akcji to wyłącznie UX – serwer sprawdza uprawnienia i stan obiegu
   * przy każdej operacji.
   */
  canDownload: boolean
  canEdit: boolean
  canApprove: boolean
  canReject: boolean
  /** Trwa akcja na dokumencie – blokuje przyciski decyzji. */
  isActing: boolean
}>()

const emit = defineEmits<{ download: []; approve: []; reject: [] }>()

const title = useTemplateRef<HTMLHeadingElement>('title')

/** Fokus na tytule – np. gdy akcja ukryła przycisk, na którym był fokus. */
function focusTitle() {
  title.value?.focus()
}

defineExpose({ focusTitle })

const ICON_PROPS = { size: 14, strokeWidth: 2, absoluteStrokeWidth: true } as const
</script>

<template>
  <div class="flex flex-wrap items-start gap-4">
    <div class="flex min-w-0 flex-col gap-2.5">
      <h1
        ref="title"
        tabindex="-1"
        class="rounded-sm text-[28px] leading-[34px] font-bold break-words text-eod-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {{ document.title }}
      </h1>
      <div class="flex flex-wrap items-center gap-2">
        <DocumentTypeBadge :type="document.type" />
        <DocumentStatusBadge :status="document.status" />
        <p class="text-xs leading-[15px] text-eod-muted-foreground">
          Zarejestrowano
          <time :datetime="document.registeredDateTime">
            {{ formatDateTimeLong(document.registeredDateTime) }}
          </time>
        </p>
      </div>
    </div>

    <div class="flex-1" />

    <div
      v-if="canDownload || canEdit || canReject || canApprove"
      class="flex flex-wrap items-center gap-2"
      data-testid="document-actions"
    >
      <Button
        v-if="canDownload"
        variant="outline"
        :class="EOD_OUTLINE_BUTTON_CLASS"
        @click="emit('download')"
      >
        <ArrowDownToLineIcon
          v-bind="ICON_PROPS"
          class="size-3.5 text-eod-primary-text"
          aria-hidden="true"
        />
        Pobierz
      </Button>
      <Button v-if="canEdit" as-child variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS">
        <RouterLink :to="{ name: 'document-edit', params: { id: document.id } }">
          <PencilIcon
            v-bind="ICON_PROPS"
            class="size-3.5 text-eod-primary-text"
            aria-hidden="true"
          />
          Edytuj
        </RouterLink>
      </Button>
      <Button
        v-if="canReject"
        variant="outline"
        :class="[
          EOD_OUTLINE_BUTTON_CLASS,
          'text-eod-status-rejected-foreground hover:text-eod-status-rejected-foreground',
        ]"
        :disabled="isActing"
        @click="emit('reject')"
      >
        <XIcon v-bind="ICON_PROPS" class="size-3.5" aria-hidden="true" />
        Odrzuć
      </Button>
      <Button
        v-if="canApprove"
        :class="[EOD_PRIMARY_BUTTON_CLASS, 'border-0']"
        :disabled="isActing"
        @click="emit('approve')"
      >
        <CheckIcon v-bind="ICON_PROPS" class="size-3.5" aria-hidden="true" />
        Zaakceptuj
      </Button>
    </div>
  </div>
</template>
