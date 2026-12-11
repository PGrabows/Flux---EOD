<script setup lang="ts">
import { computed, watch } from 'vue'

import { Input } from '@/components/ui/input'

import ErpFileDropzone from '../components/ErpFileDropzone.vue'
import ErpFormDateInput from '../components/ErpFormDateInput.vue'
import ErpFormField from '../components/ErpFormField.vue'
import ErpFormReadonly from '../components/ErpFormReadonly.vue'
import ErpFormSection from '../components/ErpFormSection.vue'
import ErpFormSelect from '../components/ErpFormSelect.vue'
import ErpInfoCard from '../components/ErpInfoCard.vue'
import ErpProcessSteps from '../components/ErpProcessSteps.vue'
import ErpRequestFormLayout from '../components/ErpRequestFormLayout.vue'
import { useErpFormField, useErpRequestForm } from '../composables/useErpRequestForm'
import type { ErpRequestFormComponentProps } from '../registry'
import { ERP_FORM_CONTROL_CLASS, ERP_FORM_NOTE_CLASS, ERP_FORM_ROW_CLASSES } from '../styles'
import { createErpServerClock, toErpLocalDay } from '../utils/clock'
import { toErpFormStatus } from '../utils/status'
import { usePersonalDataFormContextQuery } from './api'
import PersonalDataAddressFields from './components/PersonalDataAddressFields.vue'
import {
  createEmptyPersonalDataForm,
  createPersonalDataFormSchema,
  PERSONAL_DATA_EMAIL_MAX_LENGTH,
  PERSONAL_DATA_LAST_NAME_MAX_LENGTH,
  type PersonalDataFormContext,
} from './schemas'
import {
  getPersonalDataCurrentValue,
  getPersonalDataDocumentInfo,
  PERSONAL_DATA_CORRESPONDENCE_OPTIONS,
  PERSONAL_DATA_SUBMIT_LABEL,
  toChangeKindOptions,
  toCountryOptions,
  toPersonalDataApprovalSteps,
  toPersonalDataSubmission,
} from './utils'

/**
 * „Zmiana danych osobowych” (Figma 138:573): zakres zmiany (rodzaj, data obowiązywania,
 * obecne dane „· auto”), nowe dane zależne od rodzaju (adres – jak w Figmie; nazwisko,
 * rachunek, telefon, e-mail – pojedyncze pole) i dokument potwierdzający (wymagany np. przy
 * nazwisku). W panelu bocznym przebieg akceptacji i „Dobrze wiedzieć”. Wartości startowe
 * puste – Figma pokazuje stan wypełniony.
 */
const props = defineProps<ErpRequestFormComponentProps>()

const contextQuery = usePersonalDataFormContextQuery()

const EMPTY_CONTEXT: Pick<
  PersonalDataFormContext,
  'asOf' | 'changeKinds' | 'countries' | 'current'
> = {
  asOf: '1970-01-01T00:00:00',
  changeKinds: [],
  countries: [],
  current: {
    lastName: '',
    residentialAddress: { street: '', postalCode: '', city: '' },
    correspondenceAddress: null,
    phone: '',
    email: '',
    bankAccount: '',
  },
}
const context = computed(() => contextQuery.data.value)
// „Dziś” serwera (data obowiązywania) – chwila `asOf` przesuwana zegarem klienta.
const now = computed(() =>
  context.value
    ? createErpServerClock(context.value.asOf, contextQuery.dataUpdatedAt.value)
    : () => new Date(),
)

// Domyślny rodzaj zmiany zależy od listy z serwera – ustawiany raz, po wczytaniu.
const { values, controller, validateField } = useErpRequestForm({
  type: props.type,
  schema: () => createPersonalDataFormSchema(context.value ?? EMPTY_CONTEXT, () => now.value()),
  context,
  initialValues: createEmptyPersonalDataForm,
  toPayload: (formValues) => ({
    values: toPersonalDataSubmission(formValues),
    files: formValues.documents,
  }),
  toDraftPayload: ({ documents, ...rest }) => ({ values: rest, files: documents }),
})

const changeKind = useErpFormField('changeKind')
const effectiveDate = useErpFormField('effectiveDate')
const correspondenceMode = useErpFormField('correspondenceMode')
const lastName = useErpFormField('lastName')
const bankAccount = useErpFormField('bankAccount')
const phone = useErpFormField('phone')
const email = useErpFormField('email')
const documents = useErpFormField<File[]>('documents')

// Wymagalność dokumentu zależy od rodzaju; format kodu pocztowego – od kraju.
watch(
  () => values.changeKind,
  () => {
    if (documents.error !== undefined) void validateField('documents')
  },
)
watch(
  () => values.country,
  () => {
    if (values.postalCode) void validateField('postalCode')
  },
)
watch(
  () => values.correspondenceCountry,
  () => {
    if (values.correspondencePostalCode) void validateField('correspondencePostalCode')
  },
)

const kind = computed(() => values.changeKind ?? '')
const changeKindOptions = computed(() => (context.value ? toChangeKindOptions(context.value) : []))
const countryOptions = computed(() => (context.value ? toCountryOptions(context.value) : []))
const currentValue = computed(() =>
  context.value ? getPersonalDataCurrentValue(kind.value, context.value.current) : null,
)
const documentInfo = computed(() =>
  getPersonalDataDocumentInfo(kind.value, context.value ?? EMPTY_CONTEXT),
)
const approvalSteps = computed(() =>
  context.value ? toPersonalDataApprovalSteps(context.value) : [],
)
const minEffectiveDate = computed(() => (context.value ? toErpLocalDay(now.value()) : undefined))

const status = computed(() => toErpFormStatus(contextQuery))
</script>

<template>
  <ErpRequestFormLayout
    :controller="controller"
    subtitle="Wskaż, co chcesz zmienić. Pola oznaczone * są obowiązkowe."
    :submit-label="PERSONAL_DATA_SUBMIT_LABEL"
    :status="status"
    @retry="contextQuery.refetch()"
  >
    <ErpFormSection title="Zakres zmiany">
      <div :class="ERP_FORM_ROW_CLASSES[2]">
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Rodzaj zmiany"
          required
          :error="changeKind.error"
        >
          <ErpFormSelect
            :id="id"
            v-model="changeKind.value"
            name="changeKind"
            :options="changeKindOptions"
            placeholder="Wybierz rodzaj zmiany"
            aria-required="true"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="changeKind.onBlur"
          />
        </ErpFormField>
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Data obowiązywania zmiany"
          required
          :error="effectiveDate.error"
        >
          <ErpFormDateInput
            :id="id"
            v-model="effectiveDate.value"
            name="effectiveDate"
            :min="minEffectiveDate"
            required
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="effectiveDate.onBlur"
          />
        </ErpFormField>
      </div>
      <ErpFormField v-slot="{ id }" label="Obecne dane" auto>
        <ErpFormReadonly :id="id" :value="currentValue" data-testid="personal-data-current" />
      </ErpFormField>
    </ErpFormSection>

    <ErpFormSection title="Nowe dane">
      <template v-if="kind === 'residential-address'">
        <PersonalDataAddressFields target="residential" :country-options="countryOptions">
          <template #beside-country>
            <ErpFormField
              v-slot="{ id, invalid, describedby }"
              label="Adres do korespondencji"
              required
              :error="correspondenceMode.error"
            >
              <ErpFormSelect
                :id="id"
                v-model="correspondenceMode.value"
                name="correspondenceMode"
                :options="PERSONAL_DATA_CORRESPONDENCE_OPTIONS"
                placeholder="Wybierz adres do korespondencji"
                aria-required="true"
                :aria-invalid="invalid"
                :aria-describedby="describedby"
                @blur="correspondenceMode.onBlur"
              />
            </ErpFormField>
          </template>
        </PersonalDataAddressFields>
        <fieldset
          v-if="correspondenceMode.value === 'other'"
          class="flex min-w-0 flex-col gap-3.5 border-t border-eod-border pt-3.5"
          data-testid="personal-data-correspondence"
        >
          <legend class="float-left mb-3.5 w-full text-[13px] leading-4 font-semibold">
            Nowy adres do korespondencji
          </legend>
          <PersonalDataAddressFields target="correspondence" :country-options="countryOptions" />
        </fieldset>
      </template>

      <PersonalDataAddressFields
        v-else-if="kind === 'correspondence-address'"
        target="correspondence"
        :country-options="countryOptions"
      />

      <div v-else-if="kind === 'last-name'" :class="ERP_FORM_ROW_CLASSES[2]">
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Nowe nazwisko"
          required
          :error="lastName.error"
        >
          <Input
            :id="id"
            v-model="lastName.value"
            name="lastName"
            autocomplete="family-name"
            :maxlength="PERSONAL_DATA_LAST_NAME_MAX_LENGTH"
            :class="ERP_FORM_CONTROL_CLASS"
            aria-required="true"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="lastName.onBlur"
          />
        </ErpFormField>
      </div>

      <div v-else-if="kind === 'bank-account'" :class="ERP_FORM_ROW_CLASSES[1]">
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Nowy numer rachunku"
          required
          :error="bankAccount.error"
        >
          <Input
            :id="id"
            v-model="bankAccount.value"
            name="bankAccount"
            inputmode="numeric"
            autocomplete="off"
            spellcheck="false"
            maxlength="40"
            placeholder="PL00 0000 0000 0000 0000 0000 0000"
            :class="[ERP_FORM_CONTROL_CLASS, 'tabular-nums']"
            aria-required="true"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="bankAccount.onBlur"
          />
        </ErpFormField>
      </div>

      <div v-else-if="kind === 'phone'" :class="ERP_FORM_ROW_CLASSES[2]">
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Nowy numer telefonu"
          required
          :error="phone.error"
        >
          <Input
            :id="id"
            v-model="phone.value"
            name="phone"
            type="tel"
            autocomplete="tel"
            maxlength="20"
            placeholder="+48 600 000 000"
            :class="ERP_FORM_CONTROL_CLASS"
            aria-required="true"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="phone.onBlur"
          />
        </ErpFormField>
      </div>

      <div v-else-if="kind === 'email'" :class="ERP_FORM_ROW_CLASSES[2]">
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Nowy adres e-mail"
          required
          :error="email.error"
        >
          <Input
            :id="id"
            v-model="email.value"
            name="email"
            type="email"
            autocomplete="email"
            :maxlength="PERSONAL_DATA_EMAIL_MAX_LENGTH"
            :class="ERP_FORM_CONTROL_CLASS"
            aria-required="true"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="email.onBlur"
          />
        </ErpFormField>
      </div>

      <p v-else :class="ERP_FORM_NOTE_CLASS" data-testid="personal-data-no-kind">
        Wybierz rodzaj zmiany, aby podać nowe dane.
      </p>
    </ErpFormSection>

    <ErpFormSection title="Dokument potwierdzający" :aside="documentInfo.aside">
      <!-- Nazwę pola podaje tytuł sekcji – etykieta tylko dla czytników ekranu; błąd pokazuje strefa. -->
      <ErpFormField
        v-slot="{ id, labelId, describedby }"
        label="Dokument potwierdzający"
        label-hidden
        :required="documentInfo.required"
        :optional="!documentInfo.required"
        :hint="documentInfo.hint ?? undefined"
        hint-placement="above"
      >
        <ErpFileDropzone
          :id="id"
          v-model="documents.value"
          name="documents"
          :labelledby="labelId"
          :error="documents.error"
          :aria-required="documentInfo.required ? 'true' : undefined"
          :aria-describedby="describedby"
          @blur="documents.onBlur"
        />
      </ErpFormField>
    </ErpFormSection>

    <template #aside>
      <ErpProcessSteps :steps="approvalSteps" />
      <ErpInfoCard v-if="context?.tips.length" :paragraphs="context.tips" />
    </template>
  </ErpRequestFormLayout>
</template>
