<script setup lang="ts">
import { SearchIcon } from '@lucide/vue'
import { useId } from 'vue'

import { Input } from '@/components/ui/input'
import { EOD_CARD_CLASS } from '@/shared/styles/eod'

import { useDocumentFormField } from '../composables/useDocumentCreateForm'
import {
  DOCUMENT_FORM_CARD_META_CLASS,
  DOCUMENT_FORM_CARD_TITLE_CLASS,
  DOCUMENT_FORM_INPUT_CLASS,
} from '../styles'
import DocumentFormField from './DocumentFormField.vue'

withDefaults(
  defineProps<{
    /** Nazwy kontrahentów ze słownika (P10) – podpowiedzi natywnego `<datalist>`. */
    contractors: readonly string[]
    /** `columns` – krok kreatora, `stacked` – wąska kolumna podsumowania. */
    layout?: 'columns' | 'stacked'
  }>(),
  { layout: 'columns' },
)

const titleId = useId()
const listId = useId()

const fields = [
  { key: 'seller', label: 'Sprzedawca', field: useDocumentFormField('seller') },
  { key: 'buyer', label: 'Nabywca', field: useDocumentFormField('buyer') },
] as const
</script>

<template>
  <section
    :aria-labelledby="titleId"
    :class="[EOD_CARD_CLASS, 'flex flex-col gap-4 p-5']"
    data-testid="form-section-parties"
  >
    <div class="flex items-center gap-4">
      <h2 :id="titleId" tabindex="-1" data-section-title :class="DOCUMENT_FORM_CARD_TITLE_CLASS">
        Kontrahenci
      </h2>
      <div class="flex-1" />
      <p :class="DOCUMENT_FORM_CARD_META_CLASS">2 wymagane</p>
    </div>

    <div :class="['grid gap-4', layout === 'columns' && 'md:grid-cols-2']">
      <DocumentFormField
        v-for="{ key, label, field } in fields"
        :key="key"
        v-slot="{ id, invalid, describedby }"
        :label="label"
        required
        :error="field.error"
      >
        <div class="relative">
          <SearchIcon
            class="pointer-events-none absolute top-1/2 left-[13px] size-3.5 -translate-y-1/2 text-eod-muted-foreground"
            aria-hidden="true"
          />
          <Input
            :id="id"
            v-model="field.value"
            :name="key"
            :list="listId"
            autocomplete="off"
            maxlength="200"
            placeholder="Wyszukaj kontrahenta"
            required
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            :class="[DOCUMENT_FORM_INPUT_CLASS, 'pl-8']"
            @blur="field.onBlur"
          />
        </div>
      </DocumentFormField>
    </div>

    <datalist :id="listId">
      <option v-for="name in contractors" :key="name" :value="name" />
    </datalist>
  </section>
</template>
