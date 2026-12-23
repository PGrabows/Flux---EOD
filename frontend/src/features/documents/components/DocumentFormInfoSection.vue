<script setup lang="ts">
import { CalendarIcon } from '@lucide/vue'
import { computed, useId, watch } from 'vue'

import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { EOD_CARD_CLASS } from '@/shared/styles/eod'

import { useDocumentFormField } from '../composables/useDocumentCreateForm'
import { DOCUMENT_TYPE_OPTIONS } from '../constants'
import { ARCHIVE_NUMBER_MAX_LENGTH, DESCRIPTION_MAX_LENGTH, documentTypeSchema } from '../schemas'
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

const props = defineProps<{ recipients: readonly RecipientEntry[] }>()

const titleId = useId()

const type = useDocumentFormField('type')
const subtype = useDocumentFormField('subtype')
const registeredAt = useDocumentFormField('registeredAt')
const number = useDocumentFormField('number')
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
    value: entry.name,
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
        label="Data rejestracji"
        required
        :error="registeredAt.error"
      >
        <div class="relative">
          <Input
            :id="id"
            v-model="registeredAt.value"
            name="registeredAt"
            type="date"
            max="9999-12-31"
            required
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            :class="[DOCUMENT_FORM_INPUT_CLASS, 'relative pr-9', DATE_PICKER_INDICATOR_CLASS]"
            @blur="registeredAt.onBlur"
          />
          <CalendarIcon
            class="pointer-events-none absolute top-1/2 right-[13px] z-10 size-3.5 -translate-y-1/2 text-eod-muted-foreground"
            aria-hidden="true"
          />
        </div>
      </DocumentFormField>

      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Numer dokumentu"
        required
        :error="number.error"
      >
        <Input
          :id="id"
          v-model="number.value"
          name="number"
          placeholder="DOC-2026-00001"
          autocomplete="off"
          maxlength="20"
          required
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          :class="DOCUMENT_FORM_INPUT_CLASS"
          @blur="number.onBlur"
        />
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
