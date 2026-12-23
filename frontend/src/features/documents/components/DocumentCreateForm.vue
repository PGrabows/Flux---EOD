<script setup lang="ts">
import { CheckIcon, CircleAlertIcon } from '@lucide/vue'
import { computed, nextTick, useId, useTemplateRef, watch } from 'vue'
import { toast } from 'vue-sonner'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { isDemoMode } from '@/config/demo'
import {
  EOD_CARD_CLASS,
  EOD_OUTLINE_BUTTON_CLASS,
  EOD_PRIMARY_BUTTON_CLASS,
} from '@/shared/styles/eod'

import { useDocumentCreateForm } from '../composables/useDocumentCreateForm'
import { DOCUMENT_FORM_STEPS } from '../documentFormSchema'
import { DOCUMENT_FORM_CARD_META_CLASS, DOCUMENT_FORM_CARD_TITLE_CLASS } from '../styles'
import DocumentBreadcrumb from './DocumentBreadcrumb.vue'
import DocumentFileQueue from './DocumentFileQueue.vue'
import DocumentFormAttachmentsSection from './DocumentFormAttachmentsSection.vue'
import DocumentFormFinanceSection from './DocumentFormFinanceSection.vue'
import DocumentFormInfoSection from './DocumentFormInfoSection.vue'
import DocumentFormPartiesSection from './DocumentFormPartiesSection.vue'
import DocumentFormStepper from './DocumentFormStepper.vue'

const formRef = useTemplateRef<HTMLFormElement>('form')
const readinessTitleId = useId()

/** Fokus na pierwszym polu z błędem (po wyrenderowaniu komunikatów). */
async function focusFirstError() {
  await nextTick()
  formRef.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}

const {
  dictionariesQuery,
  budgets,
  budgetsStatus,
  recipients,
  contractors,
  requiredFields,
  partyRoles,
  gross,
  poRemaining,
  budgetCheck,
  attachments,
  readiness,
  stepIndex,
  isSummary,
  goNext,
  goBack,
  register,
  isRegistering,
  registered,
  queue,
  retryFiles,
  addContractor,
} = useDocumentCreateForm({ onInvalid: focusFirstError })

const { tasks: fileTasks, isRunning: isUploading } = queue
const isDemo = isDemoMode()
/** Poza demo obieg nie ma jeszcze backendu – nowy dokument dostaje pierwszy status rodzaju. */
const afterRegistration = isDemo
  ? 'Po rejestracji dokument trafi do obiegu akceptacji.'
  : 'Po rejestracji dokument dostanie numer i status „Wersja robocza”.'
const isLastStep = computed(() => stepIndex.value === DOCUMENT_FORM_STEPS.length - 1)
const currentStepId = computed(() => DOCUMENT_FORM_STEPS[stepIndex.value]?.id)

// Po zmianie kroku fokus trafia na tytuł nowej sekcji (czytnik ekranu ogłasza zmianę).
watch(stepIndex, async () => {
  await nextTick()
  formRef.value?.querySelector<HTMLElement>('[data-section-title]')?.focus()
})

function onSubmit() {
  if (isSummary.value) void register()
  else void goNext()
}

// P4: zapis wersji roboczej – osobne zadanie.
function onSaveDraft() {
  toast.info('Zapisywanie wersji roboczej będzie dostępne wkrótce.')
}

const readinessPercent = computed(() =>
  readiness.value.total ? Math.round((readiness.value.done / readiness.value.total) * 100) : 0,
)
</script>

<template>
  <div class="flex flex-col gap-6">
    <DocumentBreadcrumb current="Nowy dokument" />

    <div class="flex flex-wrap items-start gap-4">
      <div class="flex min-w-0 flex-col gap-1.5">
        <h1 class="text-[28px] leading-[34px] font-bold text-eod-foreground">Dodaj dokument</h1>
        <p class="text-[13px] leading-4 text-eod-muted-foreground">
          Uzupełnij wymagane pola i dołącz załączniki. Pola oznaczone * są obowiązkowe.
        </p>
      </div>
      <div class="flex-1" />
      <div class="flex flex-wrap items-center gap-2">
        <!-- P5: anulowanie bez potwierdzenia. -->
        <Button v-if="!registered" as-child variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS">
          <RouterLink :to="{ name: 'documents' }">Anuluj</RouterLink>
        </Button>
        <Button
          v-if="isDemo"
          variant="outline"
          :class="EOD_OUTLINE_BUTTON_CLASS"
          @click="onSaveDraft"
        >
          Zapisz wersję roboczą
        </Button>
        <Button
          v-if="isSummary && fileTasks.length === 0"
          :class="EOD_PRIMARY_BUTTON_CLASS"
          :disabled="isRegistering || registered !== null"
          :aria-busy="isRegistering ? 'true' : undefined"
          data-testid="register-document"
          @click="register()"
        >
          <CheckIcon
            :size="14"
            :stroke-width="2"
            absolute-stroke-width
            class="size-3.5"
            aria-hidden="true"
          />
          Zarejestruj dokument
        </Button>
      </div>
    </div>

    <DocumentFileQueue
      v-if="registered && fileTasks.length > 0"
      :title="`Zarejestrowano dokument ${registered.number}`"
      :tasks="fileTasks"
      :is-running="isUploading"
      @retry="retryFiles"
      @finish="$router.push({ name: 'document-details', params: { id: registered.id } })"
    />

    <section
      v-else-if="dictionariesQuery.isPending.value"
      aria-busy="true"
      aria-label="Wczytywanie formularza"
      class="flex flex-col gap-6"
      data-testid="document-form-loading"
    >
      <Skeleton class="h-[124px] rounded-(--eod-radius-lg) bg-eod-neutral" />
      <Skeleton class="h-[300px] rounded-(--eod-radius-lg) bg-eod-neutral" />
    </section>

    <section
      v-else-if="dictionariesQuery.isError.value && !dictionariesQuery.data.value"
      role="alert"
      class="flex flex-col items-center gap-3 rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface px-6 py-12 text-center"
    >
      <CircleAlertIcon class="size-6 text-eod-status-rejected-foreground" aria-hidden="true" />
      <p class="text-sm font-semibold text-eod-foreground">Nie udało się wczytać formularza.</p>
      <Button
        variant="outline"
        :class="EOD_OUTLINE_BUTTON_CLASS"
        @click="dictionariesQuery.refetch()"
      >
        Spróbuj ponownie
      </Button>
    </section>

    <form
      v-else
      ref="form"
      class="flex flex-col gap-6"
      aria-label="Nowy dokument"
      novalidate
      @submit.prevent="onSubmit"
    >
      <!-- Podsumowanie (170:384): wszystkie sekcje edytowalne na jednym widoku. -->
      <div
        v-if="isSummary"
        class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"
        data-testid="document-form-summary"
      >
        <div class="flex min-w-0 flex-col gap-6">
          <DocumentFormInfoSection :recipients="recipients" :required="requiredFields" />
          <DocumentFormFinanceSection
            :budgets="budgets"
            :required="requiredFields"
            :budgets-status="budgetsStatus"
            :gross="gross"
            :po-remaining="poRemaining"
            :budget-check="budgetCheck"
          />
          <DocumentFormAttachmentsSection v-model="attachments" />
        </div>

        <div class="flex min-w-0 flex-col gap-6">
          <DocumentFormPartiesSection
            :contractors="contractors"
            :roles="partyRoles"
            :required="requiredFields"
            :can-add-contractor="!isDemo"
            layout="stacked"
            @add-contractor="addContractor"
          />

          <section
            :aria-labelledby="readinessTitleId"
            :class="[EOD_CARD_CLASS, 'flex flex-col gap-4 p-5']"
            data-testid="registration-readiness"
          >
            <div class="flex items-center gap-4">
              <h2 :id="readinessTitleId" :class="DOCUMENT_FORM_CARD_TITLE_CLASS">
                Gotowość do rejestracji
              </h2>
              <div class="flex-1" />
              <p :class="DOCUMENT_FORM_CARD_META_CLASS" data-testid="readiness-count">
                {{ readiness.done }} z {{ readiness.total }}
              </p>
            </div>
            <div
              role="progressbar"
              aria-label="Uzupełnione pola wymagane"
              :aria-valuenow="readiness.done"
              aria-valuemin="0"
              :aria-valuemax="readiness.total"
              class="h-1.5 overflow-hidden rounded-full bg-eod-border"
            >
              <div
                class="h-full rounded-full bg-eod-primary transition-[width]"
                :style="{ width: `${readinessPercent}%` }"
              />
            </div>
            <ul class="flex flex-col gap-2.5">
              <li
                v-for="section in readiness.sections"
                :key="section.id"
                class="flex items-center gap-2.5 text-[13px] leading-4 font-medium text-eod-foreground"
                :data-complete="section.complete"
              >
                <span
                  :class="[
                    'flex size-[18px] shrink-0 items-center justify-center rounded-full',
                    section.complete
                      ? 'bg-eod-primary text-eod-primary-foreground'
                      : 'border border-eod-control-border',
                  ]"
                  aria-hidden="true"
                >
                  <CheckIcon
                    v-if="section.complete"
                    :size="11"
                    :stroke-width="2.5"
                    absolute-stroke-width
                    class="size-[11px]"
                  />
                </span>
                {{ section.label }}
                <span class="sr-only">
                  ({{ section.complete ? 'uzupełniono' : 'do uzupełnienia' }})
                </span>
              </li>
            </ul>
            <p class="text-xs leading-4 text-eod-muted-foreground">
              {{ afterRegistration }}
            </p>
          </section>
        </div>
      </div>

      <template v-else>
        <DocumentFormStepper :steps="DOCUMENT_FORM_STEPS" :current="stepIndex" />

        <DocumentFormInfoSection
          v-if="currentStepId === 'info'"
          :recipients="recipients"
          :required="requiredFields"
        />
        <DocumentFormFinanceSection
          v-else-if="currentStepId === 'finance'"
          :budgets="budgets"
          :required="requiredFields"
          :budgets-status="budgetsStatus"
          :gross="gross"
          :po-remaining="poRemaining"
          :budget-check="budgetCheck"
        />
        <DocumentFormPartiesSection
          v-else-if="currentStepId === 'parties'"
          :contractors="contractors"
          :roles="partyRoles"
          :required="requiredFields"
          :can-add-contractor="!isDemo"
          @add-contractor="addContractor"
        />
        <DocumentFormAttachmentsSection v-else v-model="attachments" />

        <div class="flex flex-wrap items-center gap-3">
          <Button
            v-if="stepIndex > 0"
            type="button"
            variant="outline"
            :class="EOD_OUTLINE_BUTTON_CLASS"
            @click="goBack"
          >
            Wstecz
          </Button>
          <div class="flex-1" />
          <p v-if="isLastStep" class="text-xs leading-4 text-eod-muted-foreground">
            {{ afterRegistration }}
          </p>
          <!-- P3: krok 4 prowadzi do podsumowania; rejestruje dopiero przycisk w podsumowaniu. -->
          <Button type="submit" :class="EOD_PRIMARY_BUTTON_CLASS" data-testid="form-next">
            {{ isLastStep ? 'Przejdź do podsumowania' : 'Dalej' }}
          </Button>
        </div>
      </template>
    </form>
  </div>
</template>
