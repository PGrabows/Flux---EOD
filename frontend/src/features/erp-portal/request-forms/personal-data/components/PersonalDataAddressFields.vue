<script setup lang="ts">
import { Input } from '@/components/ui/input'

import ErpFormField from '../../components/ErpFormField.vue'
import ErpFormSelect from '../../components/ErpFormSelect.vue'
import { useErpFormField } from '../../composables/useErpRequestForm'
import { ERP_FORM_CONTROL_CLASS, ERP_FORM_ROW_CLASSES } from '../../styles'
import type { ErpFormOption } from '../../types'
import {
  PERSONAL_DATA_ADDRESS_FIELDS,
  PERSONAL_DATA_CITY_MAX_LENGTH,
  PERSONAL_DATA_DOMESTIC_COUNTRY,
  PERSONAL_DATA_POSTAL_CODE_MAX_LENGTH,
  PERSONAL_DATA_STREET_MAX_LENGTH,
  type PersonalDataAddressTarget,
} from '../schemas'
import { formatPostalCodeInput } from '../utils'

/**
 * Pola adresu (Figma „Nowe dane”): ulica i numer, kod pocztowy, miejscowość w jednym
 * wierszu, pod nimi kraj. Slot `beside-country` – pole przed krajem w drugim wierszu (przy
 * adresie zamieszkania: „Adres do korespondencji”). Kod pocztowy dla Polski formatowany
 * w trakcie wpisywania (NN-NNN).
 */
const props = defineProps<{
  target: PersonalDataAddressTarget
  countryOptions: readonly ErpFormOption[]
}>()

const names = PERSONAL_DATA_ADDRESS_FIELDS[props.target]
const street = useErpFormField(names.street)
const postalCode = useErpFormField(names.postalCode)
const city = useErpFormField(names.city)
const country = useErpFormField(names.country)

function onPostalCodeInput(event: Event) {
  const input = event.target as HTMLInputElement
  const formatted = formatPostalCodeInput(input.value, country.value)
  // Odrzucony znak (np. litera w polskim kodzie) – pole musi pokazać wartość po formatowaniu.
  if (input.value !== formatted) input.value = formatted
  postalCode.value = formatted
}
</script>

<template>
  <div :class="ERP_FORM_ROW_CLASSES[3]">
    <ErpFormField
      v-slot="{ id, invalid, describedby }"
      label="Ulica i numer domu / lokalu"
      required
      :error="street.error"
    >
      <Input
        :id="id"
        v-model="street.value"
        :name="names.street"
        autocomplete="street-address"
        :maxlength="PERSONAL_DATA_STREET_MAX_LENGTH"
        :class="ERP_FORM_CONTROL_CLASS"
        aria-required="true"
        :aria-invalid="invalid"
        :aria-describedby="describedby"
        @blur="street.onBlur"
      />
    </ErpFormField>
    <ErpFormField
      v-slot="{ id, invalid, describedby }"
      label="Kod pocztowy"
      required
      :error="postalCode.error"
    >
      <Input
        :id="id"
        :model-value="postalCode.value"
        :name="names.postalCode"
        autocomplete="postal-code"
        :inputmode="country.value === PERSONAL_DATA_DOMESTIC_COUNTRY ? 'numeric' : 'text'"
        :maxlength="
          country.value === PERSONAL_DATA_DOMESTIC_COUNTRY
            ? 6
            : PERSONAL_DATA_POSTAL_CODE_MAX_LENGTH
        "
        :placeholder="country.value === PERSONAL_DATA_DOMESTIC_COUNTRY ? '00-000' : undefined"
        :class="ERP_FORM_CONTROL_CLASS"
        aria-required="true"
        :aria-invalid="invalid"
        :aria-describedby="describedby"
        @input="onPostalCodeInput"
        @blur="postalCode.onBlur"
      />
    </ErpFormField>
    <ErpFormField
      v-slot="{ id, invalid, describedby }"
      label="Miejscowość"
      required
      :error="city.error"
    >
      <Input
        :id="id"
        v-model="city.value"
        :name="names.city"
        autocomplete="address-level2"
        :maxlength="PERSONAL_DATA_CITY_MAX_LENGTH"
        :class="ERP_FORM_CONTROL_CLASS"
        aria-required="true"
        :aria-invalid="invalid"
        :aria-describedby="describedby"
        @blur="city.onBlur"
      />
    </ErpFormField>
  </div>

  <div :class="ERP_FORM_ROW_CLASSES[2]">
    <slot name="beside-country" />
    <ErpFormField
      v-slot="{ id, invalid, describedby }"
      label="Kraj"
      required
      :error="country.error"
    >
      <ErpFormSelect
        :id="id"
        v-model="country.value"
        :name="names.country"
        :options="countryOptions"
        placeholder="Wybierz kraj"
        aria-required="true"
        :aria-invalid="invalid"
        :aria-describedby="describedby"
        @blur="country.onBlur"
      />
    </ErpFormField>
  </div>
</template>
