<script setup lang="ts">
import { computed } from 'vue'

import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

import ErpFormChips from '../components/ErpFormChips.vue'
import ErpFormField from '../components/ErpFormField.vue'
import ErpFormSection from '../components/ErpFormSection.vue'
import ErpFormSelect from '../components/ErpFormSelect.vue'
import ErpInfoCard from '../components/ErpInfoCard.vue'
import ErpProcessSteps from '../components/ErpProcessSteps.vue'
import ErpRequestFormLayout from '../components/ErpRequestFormLayout.vue'
import { useErpFormField, useErpRequestForm } from '../composables/useErpRequestForm'
import type { ErpRequestFormComponentProps } from '../registry'
import { ERP_FORM_CONTROL_CLASS, ERP_FORM_ROW_CLASSES, ERP_FORM_TEXTAREA_CLASS } from '../styles'
import { toErpFormOptions } from '../utils/options'
import { toErpFormStatus } from '../utils/status'
import { formatErpCharCount } from '../utils/text'
import { useIdeaBoxFormContextQuery } from './api'
import {
  createEmptyIdeaBoxForm,
  createIdeaBoxFormSchema,
  IDEABOX_DESCRIPTION_MAX_LENGTH,
  IDEABOX_LOCATION_MAX_LENGTH,
  IDEABOX_TITLE_MAX_LENGTH,
  type IdeaBoxFormContext,
} from './schemas'
import {
  IDEABOX_SUBMIT_LABEL,
  toIdeaBoxAuthorshipOptions,
  toIdeaBoxEvaluationSteps,
  toIdeaBoxPayloadValues,
} from './utils'

/**
 * „IdeaBox” (Figma 139:174): pomysł (tytuł, kategoria, miejsce wdrożenia, opis) i wpływ
 * zmiany (osoby/zespoły, spodziewany efekt, autor – imiennie albo anonimowo); w panelu
 * bocznym kroki oceny i „Dobrze wiedzieć”. Wartości startowe puste (poza autorem
 * „Imiennie”) – Figma pokazuje stan wypełniony.
 */
const props = defineProps<ErpRequestFormComponentProps>()

const contextQuery = useIdeaBoxFormContextQuery()

const EMPTY_CONTEXT: Pick<IdeaBoxFormContext, 'audiences' | 'categories' | 'effects'> = {
  audiences: [],
  categories: [],
  effects: [],
}
const context = computed(() => contextQuery.data.value)

const { values, controller } = useErpRequestForm({
  type: props.type,
  schema: () => createIdeaBoxFormSchema(context.value ?? EMPTY_CONTEXT),
  initialValues: createEmptyIdeaBoxForm,
  toPayload: (formValues) => ({ values: toIdeaBoxPayloadValues(formValues, context.value) }),
  submittedMessage: (result) => `Wysłano pomysł ${result.number}.`,
})

const title = useErpFormField('title')
const categoryId = useErpFormField('categoryId')
const location = useErpFormField('location')
const description = useErpFormField('description')
const audienceIds = useErpFormField<string[]>('audienceIds')
const effectId = useErpFormField('effectId')
const authorship = useErpFormField('authorship')

const categoryOptions = computed(() => toErpFormOptions(context.value?.categories ?? []))
const audienceOptions = computed(() => toErpFormOptions(context.value?.audiences ?? []))
const effectOptions = computed(() => toErpFormOptions(context.value?.effects ?? []))
const authorshipOptions = computed(() =>
  context.value ? toIdeaBoxAuthorshipOptions(context.value) : [],
)
const evaluationSteps = computed(() =>
  context.value ? toIdeaBoxEvaluationSteps(context.value) : [],
)
const isAnonymous = computed(() => values.authorship === 'anonymous')

const status = computed(() => toErpFormStatus(contextQuery))
</script>

<template>
  <ErpRequestFormLayout
    :controller="controller"
    subtitle="Podziel się pomysłem na usprawnienie pracy lub procesów. Pola oznaczone * są obowiązkowe."
    :submit-label="IDEABOX_SUBMIT_LABEL"
    :status="status"
    @retry="contextQuery.refetch()"
  >
    <ErpFormSection title="Twój pomysł">
      <ErpFormField
        label="Krótki tytuł"
        required
        :error="title.error"
        hint-class="-mt-0.5 self-end text-[11px] leading-[13px] tabular-nums"
      >
        <template #default="{ id, invalid, describedby }">
          <Input
            :id="id"
            v-model="title.value"
            name="title"
            autocomplete="off"
            :maxlength="IDEABOX_TITLE_MAX_LENGTH"
            :class="ERP_FORM_CONTROL_CLASS"
            aria-required="true"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="title.onBlur"
          />
        </template>
        <template #hint>
          <span data-testid="ideabox-title-counter">
            <span class="sr-only">Liczba znaków: </span>
            {{ formatErpCharCount(title.value ?? '', IDEABOX_TITLE_MAX_LENGTH) }}
          </span>
        </template>
      </ErpFormField>

      <div :class="ERP_FORM_ROW_CLASSES[2]">
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Kategoria"
          required
          :error="categoryId.error"
        >
          <ErpFormSelect
            :id="id"
            v-model="categoryId.value"
            name="categoryId"
            :options="categoryOptions"
            placeholder="Wybierz kategorię"
            aria-required="true"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="categoryId.onBlur"
          />
        </ErpFormField>
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Miejsce wdrożenia"
          required
          :error="location.error"
        >
          <Input
            :id="id"
            v-model="location.value"
            name="location"
            placeholder="np. dział, zespół, lokalizacja"
            :maxlength="IDEABOX_LOCATION_MAX_LENGTH"
            :class="ERP_FORM_CONTROL_CLASS"
            aria-required="true"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="location.onBlur"
          />
        </ErpFormField>
      </div>

      <ErpFormField
        v-slot="{ id, invalid, describedby }"
        label="Opis pomysłu"
        required
        :error="description.error"
      >
        <Textarea
          :id="id"
          v-model="description.value"
          name="description"
          rows="5"
          :maxlength="IDEABOX_DESCRIPTION_MAX_LENGTH"
          placeholder="Co dziś nie działa i co proponujesz zmienić?"
          :class="[ERP_FORM_TEXTAREA_CLASS, 'min-h-30']"
          aria-required="true"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          @blur="description.onBlur"
        />
      </ErpFormField>
    </ErpFormSection>

    <ErpFormSection title="Wpływ zmiany">
      <ErpFormField
        v-slot="{ id, labelId, invalid, describedby }"
        label="Osoby i zespoły, których dotyczy zmiana"
        required
        :error="audienceIds.error"
      >
        <ErpFormChips
          :id="id"
          v-model="audienceIds.value"
          name="audienceIds"
          :labelledby="labelId"
          :options="audienceOptions"
          add-label="Dodaj osobę lub zespół"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          @blur="audienceIds.onBlur"
        />
      </ErpFormField>

      <div :class="ERP_FORM_ROW_CLASSES[2]">
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Spodziewany efekt"
          required
          :error="effectId.error"
        >
          <ErpFormSelect
            :id="id"
            v-model="effectId.value"
            name="effectId"
            :options="effectOptions"
            placeholder="Wybierz efekt"
            aria-required="true"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="effectId.onBlur"
          />
        </ErpFormField>
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Autor zgłoszenia"
          required
          :error="authorship.error"
          :hint="isAnonymous ? context?.anonymousNote : undefined"
        >
          <ErpFormSelect
            :id="id"
            v-model="authorship.value"
            name="authorship"
            :options="authorshipOptions"
            placeholder="Wybierz autora"
            aria-required="true"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="authorship.onBlur"
          />
        </ErpFormField>
      </div>
    </ErpFormSection>

    <template #aside>
      <ErpProcessSteps title="Jak oceniamy pomysły" :steps="evaluationSteps" />
      <ErpInfoCard v-if="context" :paragraphs="context.notes" />
    </template>
  </ErpRequestFormLayout>
</template>
