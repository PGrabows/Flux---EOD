<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { toast } from 'vue-sonner'

import { isDemoMode } from '@/config/demo'

import { useDocumentHistoryQuery } from '../api/documentDetails'
import { useDocumentDetailsActions } from '../composables/useDocumentDetailsActions'
import { useDocumentTab } from '../composables/useDocumentTab'
import { DEFAULT_DOCUMENT_TAB } from '../constants'
import { DOCUMENT_TABS } from '../schemas'
import type { DocumentAttachment, DocumentDetails, DocumentTab } from '../types'
import DocumentAttachmentsPanel from './DocumentAttachmentsPanel.vue'
import DocumentBreadcrumb from './DocumentBreadcrumb.vue'
import DocumentCommentsPanel from './DocumentCommentsPanel.vue'
import DocumentDetailsHeader from './DocumentDetailsHeader.vue'
import DocumentDetailsTabs from './DocumentDetailsTabs.vue'
import DocumentFinancePanel from './DocumentFinancePanel.vue'
import DocumentHistoryPanel from './DocumentHistoryPanel.vue'
import DocumentImagePreviewDialog from './DocumentImagePreviewDialog.vue'
import DocumentInfoPanel from './DocumentInfoPanel.vue'
import DocumentRejectDialog from './DocumentRejectDialog.vue'
import DocumentWorkflowCard from './DocumentWorkflowCard.vue'

const props = defineProps<{ document: DocumentDetails }>()

const actions = useDocumentDetailsActions(() => props.document)
const {
  canDownload,
  canPreview,
  canViewHistory,
  canApprove,
  canReject,
  isActing,
  isRejecting,
  downloading,
} = actions

const tabs = computed(() =>
  DOCUMENT_TABS.filter(
    (item) =>
      (item !== 'comments' || actions.canComment) && (item !== 'history' || canViewHistory.value),
  ),
)
const routeTab = useDocumentTab()
/** Zakładka z adresu; niedostępna (np. historia bez uprawnienia) daje „Informacje”. */
const tab = computed<DocumentTab>({
  get: () => (tabs.value.includes(routeTab.value) ? routeTab.value : DEFAULT_DOCUMENT_TAB),
  set: (value) => {
    routeTab.value = value
  },
})

const {
  data: history,
  isError: isHistoryError,
  refetch: refetchHistory,
} = useDocumentHistoryQuery(() => props.document.id, canViewHistory)

const previewedImage = ref<DocumentAttachment | null>(null)

/** Główny przycisk „Pobierz”: jedyny plik od razu, a przy kilku – lista do wyboru. */
const canDownloadDocument = computed(
  () => canDownload.value && (isDemoMode() || props.document.attachments.length > 0),
)

async function onDownload() {
  if (isDemoMode()) {
    toast.info('Pobieranie dokumentu jest niedostępne w wersji demonstracyjnej.')
    return
  }
  const [first, ...others] = props.document.attachments
  if (first && others.length === 0) await actions.downloadAttachment(first)
  else tab.value = 'attachments'
}

const header = useTemplateRef<InstanceType<typeof DocumentDetailsHeader>>('header')

const rejectOpen = ref(false)
/** Etap, którego dotyczy odrzucenie – ustalony w chwili otwarcia dialogu. */
const rejectStepId = ref<string | undefined>()

const decisionsHidden = () => !canApprove.value && !canReject.value

function openReject() {
  rejectStepId.value = actions.currentStepId.value
  rejectOpen.value = true
}

async function onApprove() {
  if (!(await actions.approve())) return
  await nextTick()
  // Przyciski decyzji zniknęły (ostatnia akceptacja) – fokus nie może zostać na body.
  if (decisionsHidden()) header.value?.focusTitle()
}

/** Po odrzuceniu przycisk „Odrzuć” znika – fokus wraca na tytuł zamiast na body. */
function onRejectCloseAutoFocus(event: Event) {
  if (!decisionsHidden()) return
  event.preventDefault()
  header.value?.focusTitle()
}

const counts = computed(() => ({
  attachments: props.document.attachments.length,
  comments: props.document.comments.length,
  history: history.value?.length,
}))

async function onRejectConfirm(reason: string) {
  if (await actions.reject(reason, rejectStepId.value)) rejectOpen.value = false
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <DocumentBreadcrumb :current="document.number" />

    <DocumentDetailsHeader
      ref="header"
      :document="document"
      :can-download="canDownloadDocument"
      :can-edit="document.canEdit === true"
      :can-approve="canApprove"
      :can-reject="canReject"
      :is-acting="isActing"
      @download="onDownload"
      @approve="onApprove"
      @reject="openReject"
    />

    <DocumentWorkflowCard v-if="document.workflow.length > 0" :steps="document.workflow" />

    <DocumentDetailsTabs v-model="tab" :tabs="tabs" :counts="counts">
      <template #info>
        <DocumentInfoPanel :document="document" />
      </template>
      <template #finance>
        <DocumentFinancePanel :finance="document.finance" />
      </template>
      <template #attachments>
        <DocumentAttachmentsPanel
          :attachments="document.attachments"
          :can-download="canDownload"
          :downloading="downloading"
          :preview-url="canPreview ? actions.previewUrl : undefined"
          @download="actions.downloadAttachment"
          @preview-image="previewedImage = $event"
        />
      </template>
      <template #comments>
        <DocumentCommentsPanel
          :comments="document.comments"
          :submit-comment="actions.addComment"
          :disabled="isActing"
        />
      </template>
      <template #history>
        <DocumentHistoryPanel
          :entries="history"
          :is-error="isHistoryError"
          @retry="refetchHistory()"
        />
      </template>
    </DocumentDetailsTabs>

    <DocumentImagePreviewDialog
      :attachment="previewedImage"
      :preview-url="actions.previewUrl"
      @close="previewedImage = null"
    />

    <DocumentRejectDialog
      v-model:open="rejectOpen"
      :document-number="document.number"
      :pending="isRejecting"
      @confirm="onRejectConfirm"
      @close-auto-focus="onRejectCloseAutoFocus"
    />
  </div>
</template>
