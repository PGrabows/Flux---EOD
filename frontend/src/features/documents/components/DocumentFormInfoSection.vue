<script setup lang="ts">
import { CalendarIcon } from '@lucide/vue'
import { computed, useId, watch } from 'vue'

import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { EOD_CARD_CLASS } from '@/shared/styles/eod'

import { useDocumentFormField } from '../composables/useDocumentForm'
import { DOCUMENT_TYPE_OPTIONS } from '../constants'
import type { DocumentFormFieldName } from '../documentFormSchema'
import {
  ARCHIVE_NUMBER_MAX_LENGTH,
  DESCRIPTION_MAX_LENGTH,
  documentTypeSchema,
  EXTERNAL_NUMBER_MAX_LENGTH,
  TITLE_MAX_LENGTH,
} from '../schemas'
import {
  DATE_PICKER_INDICATOR_CLASS,
  DOCUMENT_FORM_CARD_TITLE_CLASS,
  DOCUMENT_FORM_INPUT_CLASS,
  DOCUMENT_FORM_TEXTAREA_CLASS,
} from '../styles'
import type { RecipientEntry } from '../utils/documentCreate'
import { getSubtypeOptions } from '../utils/documentList'
import DocumentFilterSelect from './DocumentFilterSelect.vue'
import DocumentFormField from './DocumentFormField.vue'

const props = defineProps<{
  recipients: readonly RecipientEntry[]
  required: ReadonlySet<DocumentFormFieldName>
  /** Edytowany dokument – numer i data rejestracji są nadane i niezmienne. */
  number?: string
}>()

const titleId = useId()

const type = useDocumentFormField('type')
const subtype = useDocumentFormField('subtype')
const title = useDocumentFormField('title')
const externalNumber = useDocumentFormField('externalNumber')
const documentDate = useDocumentFormField('documentDate')
const archiveNumber = useDocumentFormField('archiveNumber')
const recipient = useDocumentFormField('recipient')
const description = useDocumentFormField('description')

const subtypeOptions = computed(() =>
  getSubtypeOptions(documentTypeSchema.safeParse(type.value).data ?? null),
)

// Podtyp spoza nowego rodzaju jest czyszczony.
watch(
  () => type.value,
  () => {
    if (subtype.value && !subtypeOptions.value.some((option) => option.value === subtype.value)) {
      subtype.value = ''
    }
  },
)

const recipientOptions = computed(() =>
  props.recipients.map((entry) => ({
    value: entry.id,
    label: [entry.name, entry.department].filter(Boolean).join(', '),
  })),
)
</script>

<template>
  <section
    :aria-labelledby="titleId"
    :class="[EOD_CARD_CLASS, 'flex flex-col gap-4 p-5']"
    data-testid="form-section-info"
  >
    <h2 :id="titleId" tabindex="-1" data-section-title :class="DOCUMENT_FORM_CARD_TITLE_CLASS">
      Informacje o dokumencie
    </h2>
    <p class="-mt-2 text-xs leading-4 text-eod-muted-foreground" data-testid="form-number-note">
      <template v-if="number">Numer dokumentu: {{ number }}</template>
      <template v-else>Numer dokumentu i datę rejestracji nada system.</template>
    </p>

    <div class="grid gap-4 md:grid-cols-3">
      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Rodzaj dokumentu"
        required
        :error="type.error"
      >
        <DocumentFilterSelect
          :id="id"
          v-model="type.value"
          name="type"
          :options="DOCUMENT_TYPE_OPTIONS"
          placeholder="Wybierz rodzaj"
          required
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          @blur="type.onBlur"
        />
      </DocumentFormField>

      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Podtyp"
        required
        :error="subtype.error"
      >
        <DocumentFilterSelect
          :id="id"
          v-model="subtype.value"
          name="subtype"
          :options="subtypeOptions"
          :placeholder="subtypeOptions.length ? 'Wybierz podtyp' : 'Najpierw wybierz rodzaj'"
          :disabled="subtypeOptions.length === 0"
          required
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          @blur="subtype.onBlur"
        />
      </DocumentFormField>

      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Tytuł"
        :required="required.has('title')"
        :hint="required.has('title') ? undefined : 'puste – nada go system'"
        :error="title.error"
      >
        <Input
          :id="id"
          v-model="title.value"
          name="title"
          autocomplete="off"
          :maxlength="TITLE_MAX_LENGTH"
          :required="required.has('title')"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          :class="DOCUMENT_FORM_INPUT_CLASS"
          @blur="title.onBlur"
        />
      </DocumentFormField>

      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Numer wystawcy"
        hint="np. numer faktury"
        :error="externalNumber.error"
      >
        <Input
          :id="id"
          v-model="externalNumber.value"
          name="externalNumber"
          autocomplete="off"
          :maxlength="EXTERNAL_NUMBER_MAX_LENGTH"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          :class="DOCUMENT_FORM_INPUT_CLASS"
          @blur="externalNumber.onBlur"
        />
      </DocumentFormField>

      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Data wystawienia"
        :error="documentDate.error"
      >
        <div class="relative">
          <Input
            :id="id"
            v-model="documentDate.value"
            name="documentDate"
            type="date"
            max="9999-12-31"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            :class="[DOCUMENT_FORM_INPUT_CLASS, 'relative pr-9', DATE_PICKER_INDICATOR_CLASS]"
            @blur="documentDate.onBlur"
          />
          <CalendarIcon
            class="pointer-events-none absolute top-1/2 right-[13px] z-10 size-3.5 -translate-y-1/2 text-eod-muted-foreground"
            aria-hidden="true"
          />
        </div>
      </DocumentFormField>

      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Numer archiwalny"
        required
        :error="archiveNumber.error"
      >
        <Input
          :id="id"
          v-model="archiveNumber.value"
          name="archiveNumber"
          autocomplete="off"
          :maxlength="ARCHIVE_NUMBER_MAX_LENGTH"
          required
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          :class="DOCUMENT_FORM_INPUT_CLASS"
          @blur="archiveNumber.onBlur"
        />
      </DocumentFormField>

      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Odbiorca (w firmie)"
        required
        :error="recipient.error"
      >
        <DocumentFilterSelect
          :id="id"
          v-model="recipient.value"
          name="recipient"
          :options="recipientOptions"
          placeholder="Wybierz odbiorcę"
          required
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          @blur="recipient.onBlur"
        />
      </DocumentFormField>
    </div>

    <DocumentFormField
      v-slot="{ id, invalid, describedby }"
      label="Opis"
      required
      :error="description.error"
    >
      <Textarea
        :id="id"
        v-model="description.value"
        name="description"
        rows="4"
        :maxlength="DESCRIPTION_MAX_LENGTH"
        required
        :aria-invalid="invalid"
        :aria-describedby="describedby"
        :class="DOCUMENT_FORM_TEXTAREA_CLASS"
        @blur="description.onBlur"
      />
    </DocumentFormField>
  </section>
</template>
