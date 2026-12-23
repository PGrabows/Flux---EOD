<script setup lang="ts">
import { PlusIcon, SearchIcon } from '@lucide/vue'
import { computed, ref, useId } from 'vue'

import { Input } from '@/components/ui/input'
import { EOD_CARD_CLASS } from '@/shared/styles/eod'

import { useDocumentFormField } from '../composables/useDocumentForm'
import { PARTY_ROLE_LABELS } from '../constants'
import type { DocumentFormFieldName } from '../documentFormSchema'
import {
  DOCUMENT_FORM_CARD_META_CLASS,
  DOCUMENT_FORM_CARD_TITLE_CLASS,
  DOCUMENT_FORM_INPUT_CLASS,
} from '../styles'
import { type ContractorEntry, findContractor } from '../utils/contractors'
import type { PartyRoles } from '../utils/documentForm'
import DocumentContractorDialog from './DocumentContractorDialog.vue'
import DocumentFormField from './DocumentFormField.vue'

const props = withDefaults(
  defineProps<{
    /** Słownik kontrahentów (P10) – podpowiedzi natywnego `<datalist>`. */
    contractors: readonly ContractorEntry[]
    /** Role stron zależą od rodzaju dokumentu. */
    roles: PartyRoles
    required: ReadonlySet<DocumentFormFieldName>
    /** Można dodać firmę do słownika. */
    canAddContractor: boolean
    /** `columns` – krok kreatora, `stacked` – wąska kolumna podsumowania. */
    layout?: 'columns' | 'stacked'
  }>(),
  { layout: 'columns' },
)

const titleId = useId()
const listId = useId()

const emit = defineEmits<{ addContractor: [entry: ContractorEntry, field: PartyField] }>()

type PartyField = 'seller' | 'buyer'

const partyFields = {
  seller: useDocumentFormField('seller'),
  buyer: useDocumentFormField('buyer'),
}
const fields = computed(() =>
  (['seller', 'buyer'] as const).map((key, index) => ({
    key,
    label: PARTY_ROLE_LABELS[props.roles[index]!],
    field: partyFields[key],
  })),
)
const requiredCount = computed(
  () => fields.value.filter(({ key }) => props.required.has(key)).length,
)

/** Sama nazwa albo NIP wystarczą, jeśli wskazują jedną firmę. */
function onBlur(field: (typeof partyFields)[PartyField], event: Event) {
  const contractor = findContractor(props.contractors, field.value)
  if (contractor) field.value = contractor.label
  field.onBlur(event)
}

/** Pole, dla którego dodajemy firmę; `null` – dialog zamknięty. */
const addingFor = ref<PartyField | null>(null)
/** Wpisana nazwa, której nie ma w słowniku, trafia do dialogu. */
const suggestedName = computed(() => {
  const text = addingFor.value ? partyFields[addingFor.value].value : ''
  return findContractor(props.contractors, text) ? '' : text
})

function onCreated(entry: ContractorEntry) {
  if (addingFor.value) emit('addContractor', entry, addingFor.value)
  addingFor.value = null
}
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
      <p :class="DOCUMENT_FORM_CARD_META_CLASS">
        {{ requiredCount > 0 ? `${requiredCount} wymagane` : 'opcjonalnie' }}
      </p>
    </div>

    <div :class="['grid gap-4', layout === 'columns' && 'md:grid-cols-2']">
      <div v-for="{ key, label, field } in fields" :key="key" class="flex min-w-0 flex-col gap-2">
        <DocumentFormField
          v-slot="{ id, invalid, describedby }"
          :label="label"
          :required="required.has(key)"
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
              maxlength="230"
              placeholder="Nazwa lub NIP"
              :required="required.has(key)"
              :aria-invalid="invalid"
              :aria-describedby="describedby"
              :class="[DOCUMENT_FORM_INPUT_CLASS, 'pl-8']"
              @blur="onBlur(field, $event)"
            />
          </div>
        </DocumentFormField>
        <button
          v-if="canAddContractor"
          type="button"
          class="flex items-center gap-1 self-start rounded-(--eod-radius-xs) text-xs leading-4 font-medium text-eod-primary-text outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          :aria-label="`Dodaj nową firmę: ${label}`"
          @click="addingFor = key"
        >
          <PlusIcon class="size-3" :stroke-width="2" aria-hidden="true" />
          Dodaj nową firmę
        </button>
      </div>
    </div>

    <datalist :id="listId">
      <option v-for="{ id, label } in contractors" :key="id" :value="label" />
    </datalist>

    <DocumentContractorDialog
      :open="addingFor !== null"
      :suggested-name="suggestedName"
      @close="addingFor = null"
      @created="onCreated"
    />
  </section>
</template>
