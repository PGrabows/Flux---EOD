<script setup lang="ts">
import { CheckIcon } from '@lucide/vue'
import { nextTick, useTemplateRef } from 'vue'

import { Button } from '@/components/ui/button'
import { EOD_OUTLINE_BUTTON_CLASS, EOD_PRIMARY_BUTTON_CLASS } from '@/shared/styles/eod'

import type { DocumentFormDictionaries } from '../api/documentCreate'
import type { EditableDocument } from '../apiSchemas'
import { useDocumentEditForm } from '../composables/useDocumentEditForm'
import DocumentBreadcrumb from './DocumentBreadcrumb.vue'
import DocumentFileQueue from './DocumentFileQueue.vue'
import DocumentFormAttachmentsSection from './DocumentFormAttachmentsSection.vue'
import DocumentFormFinanceSection from './DocumentFormFinanceSection.vue'
import DocumentFormInfoSection from './DocumentFormInfoSection.vue'
import DocumentFormPartiesSection from './DocumentFormPartiesSection.vue'

const props = defineProps<{
  /** Wartości startowe – późniejsze zmiany propsów nie nadpisują formularza. */
  document: EditableDocument
  dictionaries: DocumentFormDictionaries
}>()

const formRef = useTemplateRef<HTMLFormElement>('form')
const conflictRef = useTemplateRef<HTMLElement>('conflictAlert')

/** Fokus na pierwszym polu z błędem (po wyrenderowaniu komunikatów). */
async function focusFirstError() {
  await nextTick()
  formRef.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}

async function focusConflict() {
  await nextTick()
  conflictRef.value?.focus()
}

const {
  original,
  recipients,
  contractors,
  budgets,
  budgetsStatus,
  requiredFields,
  partyRoles,
  gross,
  poRemaining,
  budgetCheck,
  attachments,
  existingFiles,
  removedFiles,
  replacedFiles,
  conflict,
  save,
  isSaving,
  isSaved,
  queue,
  retryFiles,
  goToDetails,
  addContractor,
} = useDocumentEditForm({
  document: props.document,
  dictionaries: props.dictionaries,
  onInvalid: focusFirstError,
  onConflict: focusConflict,
})
const { tasks: fileTasks, isRunning: isUploading } = queue
</script>

<template>
  <div class="flex flex-col gap-6">
    <DocumentBreadcrumb :current="original.number" />

    <div class="flex flex-wrap items-start gap-4">
      <div class="flex min-w-0 flex-col gap-1.5">
        <h1 class="text-[28px] leading-[34px] font-bold text-eod-foreground">Edytuj dokument</h1>
        <p class="text-[13px] leading-4 text-eod-muted-foreground">
          Pola oznaczone * są obowiązkowe. Zmiany w plikach też zapisze przycisk „Zapisz zmiany”.
        </p>
      </div>
      <div class="flex-1" />
      <div v-if="fileTasks.length === 0" class="flex flex-wrap items-center gap-2">
        <Button as-child variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS">
          <RouterLink :to="{ name: 'document-details', params: { id: original.id } }">
            Anuluj
          </RouterLink>
        </Button>
        <Button
          :class="EOD_PRIMARY_BUTTON_CLASS"
          :disabled="isSaving || isSaved"
          :aria-busy="isSaving ? 'true' : undefined"
          data-testid="save-document"
          @click="save()"
        >
          <CheckIcon
            :size="14"
            :stroke-width="2"
            absolute-stroke-width
            class="size-3.5"
            aria-hidden="true"
          />
          Zapisz zmiany
        </Button>
      </div>
    </div>

    <DocumentFileQueue
      v-if="fileTasks.length > 0"
      :title="`Zapisano dane dokumentu ${original.number}`"
      :tasks="fileTasks"
      :is-running="isUploading"
      @retry="retryFiles"
      @finish="goToDetails"
    />

    <template v-else>
      <section
        v-if="conflict"
        ref="conflictAlert"
        role="alert"
        tabindex="-1"
        class="flex flex-col gap-2 rounded-(--eod-radius-md) border border-eod-chart-warning/40 bg-eod-status-in-approval/40 px-4 py-3 text-[13px] leading-5 text-eod-status-in-approval-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        data-testid="edit-conflict"
      >
        <p class="font-semibold">Ktoś inny zmienił ten dokument, zanim udało się go zapisać</p>
        <p>
          Twoje zmiany są nadal w formularzu, a pozostałe pola pokazują aktualne wartości. Sprawdź
          je i zapisz ponownie.
        </p>
        <template v-if="conflict.fields.length > 0">
          <p>Te pola zmieniła też druga osoba. Twój zapis zastąpi jej wartości:</p>
          <ul class="list-disc pl-5">
            <li v-for="field in conflict.fields" :key="field.label" class="break-words">
              <strong class="font-semibold">{{ field.label }}</strong> – teraz zapisane:
              {{ field.saved }}
            </li>
          </ul>
        </template>
      </section>

      <form
        ref="form"
        class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"
        aria-label="Edycja dokumentu"
        novalidate
        @submit.prevent="save()"
      >
        <div class="flex min-w-0 flex-col gap-6">
          <DocumentFormInfoSection
            :recipients="recipients"
            :required="requiredFields"
            :number="original.number"
          />
          <DocumentFormFinanceSection
            :budgets="budgets"
            :required="requiredFields"
            :budgets-status="budgetsStatus"
            :gross="gross"
            :po-remaining="poRemaining"
            :budget-check="budgetCheck"
          />
          <DocumentFormAttachmentsSection
            v-model="attachments"
            v-model:removed="removedFiles"
            v-model:replaced="replacedFiles"
            :existing="existingFiles"
          />
        </div>
        <DocumentFormPartiesSection
          :contractors="contractors"
          :roles="partyRoles"
          :required="requiredFields"
          can-add-contractor
          layout="stacked"
          @add-contractor="addContractor"
        />
      </form>
    </template>
  </div>
</template>
