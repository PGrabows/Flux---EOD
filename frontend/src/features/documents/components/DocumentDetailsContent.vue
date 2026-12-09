<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from 'vue'

import { useDocumentDetailsActions } from '../composables/useDocumentDetailsActions'
import { useDocumentTab } from '../composables/useDocumentTab'
import type { DocumentDetails } from '../types'
import DocumentAttachmentsPanel from './DocumentAttachmentsPanel.vue'
import DocumentBreadcrumb from './DocumentBreadcrumb.vue'
import DocumentCommentsPanel from './DocumentCommentsPanel.vue'
import DocumentDetailsHeader from './DocumentDetailsHeader.vue'
import DocumentDetailsTabs from './DocumentDetailsTabs.vue'
import DocumentFinancePanel from './DocumentFinancePanel.vue'
import DocumentHistoryPanel from './DocumentHistoryPanel.vue'
import DocumentInfoPanel from './DocumentInfoPanel.vue'
import DocumentRejectDialog from './DocumentRejectDialog.vue'
import DocumentWorkflowCard from './DocumentWorkflowCard.vue'

const props = defineProps<{ document: DocumentDetails }>()

const tab = useDocumentTab()

const actions = useDocumentDetailsActions(() => props.document)
const { canDownload, canApprove, canReject, isActing, isRejecting } = actions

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
  history: props.document.history.length,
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
      :can-download="canDownload"
      :can-approve="canApprove"
      :can-reject="canReject"
      :is-acting="isActing"
      @download="actions.download"
      @approve="onApprove"
      @reject="openReject"
    />

    <DocumentWorkflowCard :steps="document.workflow" />

    <DocumentDetailsTabs v-model="tab" :counts="counts">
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
          @download="actions.downloadAttachment"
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
        <DocumentHistoryPanel :entries="document.history" />
      </template>
    </DocumentDetailsTabs>

    <DocumentRejectDialog
      v-model:open="rejectOpen"
      :document-number="document.number"
      :pending="isRejecting"
      @confirm="onRejectConfirm"
      @close-auto-focus="onRejectCloseAutoFocus"
    />
  </div>
</template>
