<script setup lang="ts">
import { CalendarIcon } from '@lucide/vue'
import { computed, useId } from 'vue'

import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { EOD_CARD_CLASS } from '@/shared/styles/eod'

import { useDocumentFormField } from '../composables/useDocumentForm'
import { CURRENCY_OPTIONS, VAT_OPTIONS } from '../constants'
import type { DocumentFormFieldName } from '../documentFormSchema'
import { REJECT_REASON_MAX_LENGTH } from '../schemas'
import {
  DATE_PICKER_INDICATOR_CLASS,
  DOCUMENT_FORM_CARD_TITLE_CLASS,
  DOCUMENT_FORM_INPUT_CLASS,
  DOCUMENT_FORM_READONLY_CLASS,
  DOCUMENT_FORM_TEXTAREA_CLASS,
} from '../styles'
import type { BudgetOption } from '../types'
import { type BudgetCheck, parseFormAmount } from '../utils/amount'
import { formatMoney } from '../utils/format'
import DocumentFilterSelect from './DocumentFilterSelect.vue'
import DocumentFormField from './DocumentFormField.vue'

const props = defineProps<{
  /** `null` – brak listy budżetów (nie mają backendu): kod wpisuje użytkownik. */
  budgets: readonly BudgetOption[] | null
  required: ReadonlySet<DocumentFormFieldName>
  budgetsStatus: 'pending' | 'error' | 'success'
  gross: number | null
  poRemaining: number | null
  budgetCheck: BudgetCheck | null
}>()

const titleId = useId()
const budgetInfoId = useId()

const netAmount = useDocumentFormField('netAmount')
const vatRate = useDocumentFormField('vatRate')
const currency = useDocumentFormField('currency')
const poCode = useDocumentFormField('poCode')
const poAmount = useDocumentFormField('poAmount')
const paymentDueDate = useDocumentFormField('paymentDueDate')
const budgetCode = useDocumentFormField('budgetCode')
const overrunJustification = useDocumentFormField('overrunJustification')

/** Po opuszczeniu pola kwota dostaje format „18 450,00” (wpis niepoprawny zostaje bez zmian). */
function onAmountBlur(field: typeof netAmount, event: Event) {
  const amount = parseFormAmount(field.value)
  if (amount !== null && Number.isFinite(amount) && amount >= 0) field.value = formatMoney(amount)
  field.onBlur(event)
}

const budgetOptions = computed(() =>
  (props.budgets ?? []).map((budget) => ({
    value: budget.code,
    label: `${budget.code} · ${budget.name}`,
  })),
)

const budgetPlaceholder = computed(() => {
  if (props.budgetsStatus === 'pending') return 'Wczytywanie budżetów…'
  if (props.budgetsStatus === 'error') return 'Nie udało się wczytać budżetów'
  return props.budgets?.length ? 'Wybierz budżet' : 'Brak budżetów'
})

/** Bez listy budżetów nie wiemy, czy kwota mieści się w budżecie – uzasadnienie jest opcjonalne. */
const hasJustification = computed(
  () =>
    props.budgetCheck?.exceeded === true ||
    (props.budgets === null && (budgetCode.value !== '' || overrunJustification.value !== '')),
)

const autoValue = (amount: number | null) => (amount === null ? '' : formatMoney(amount))

const describedBy = (...ids: (string | undefined | false)[]) =>
  ids.filter(Boolean).join(' ') || undefined
</script>

<template>
  <section
    :aria-labelledby="titleId"
    :class="[EOD_CARD_CLASS, 'flex flex-col gap-4 p-5']"
    data-testid="form-section-finance"
  >
    <h2 :id="titleId" tabindex="-1" data-section-title :class="DOCUMENT_FORM_CARD_TITLE_CLASS">
      Dane finansowe
    </h2>

    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Wartość netto"
        :required="required.has('netAmount')"
        :error="netAmount.error"
      >
        <Input
          :id="id"
          v-model="netAmount.value"
          name="netAmount"
          inputmode="decimal"
          autocomplete="off"
          placeholder="0,00"
          maxlength="20"
          :required="required.has('netAmount')"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          :class="DOCUMENT_FORM_INPUT_CLASS"
          @blur="onAmountBlur(netAmount, $event)"
        />
      </DocumentFormField>

      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="VAT"
        :required="required.has('vatRate')"
        :error="vatRate.error"
      >
        <DocumentFilterSelect
          :id="id"
          v-model="vatRate.value"
          name="vatRate"
          :options="VAT_OPTIONS"
          :required="required.has('vatRate')"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          @blur="vatRate.onBlur"
        />
      </DocumentFormField>

      <DocumentFormField v-slot="{ id }" label="Wartość brutto" hint="auto">
        <Input
          :id="id"
          :model-value="autoValue(gross)"
          readonly
          data-testid="gross-amount"
          :class="[DOCUMENT_FORM_INPUT_CLASS, DOCUMENT_FORM_READONLY_CLASS]"
        />
      </DocumentFormField>

      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Waluta"
        :required="required.has('currency')"
        :error="currency.error"
      >
        <DocumentFilterSelect
          :id="id"
          v-model="currency.value"
          name="currency"
          :options="CURRENCY_OPTIONS"
          :required="required.has('currency')"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          @blur="currency.onBlur"
        />
      </DocumentFormField>

      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Numer PO"
        :required="required.has('poCode')"
        :error="poCode.error"
      >
        <Input
          :id="id"
          v-model="poCode.value"
          name="poCode"
          placeholder="PO-2026-0001"
          autocomplete="off"
          maxlength="20"
          :required="required.has('poCode')"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          :class="DOCUMENT_FORM_INPUT_CLASS"
          @blur="poCode.onBlur"
        />
      </DocumentFormField>

      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Wartość PO"
        :required="required.has('poAmount')"
        :error="poAmount.error"
      >
        <Input
          :id="id"
          v-model="poAmount.value"
          name="poAmount"
          inputmode="decimal"
          autocomplete="off"
          placeholder="0,00"
          maxlength="20"
          :required="required.has('poAmount')"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          :class="DOCUMENT_FORM_INPUT_CLASS"
          @blur="onAmountBlur(poAmount, $event)"
        />
      </DocumentFormField>

      <DocumentFormField v-slot="{ id }" label="Pozostało z PO" hint="auto">
        <Input
          :id="id"
          :model-value="autoValue(poRemaining)"
          readonly
          data-testid="po-remaining"
          :class="[DOCUMENT_FORM_INPUT_CLASS, DOCUMENT_FORM_READONLY_CLASS]"
        />
      </DocumentFormField>

      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Termin płatności"
        :required="required.has('paymentDueDate')"
        :error="paymentDueDate.error"
      >
        <div class="relative">
          <Input
            :id="id"
            v-model="paymentDueDate.value"
            name="paymentDueDate"
            type="date"
            max="9999-12-31"
            :required="required.has('paymentDueDate')"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            :class="[DOCUMENT_FORM_INPUT_CLASS, 'relative pr-9', DATE_PICKER_INDICATOR_CLASS]"
            @blur="paymentDueDate.onBlur"
          />
          <CalendarIcon
            class="pointer-events-none absolute top-1/2 right-[13px] z-10 size-3.5 -translate-y-1/2 text-eod-muted-foreground"
            aria-hidden="true"
          />
        </div>
      </DocumentFormField>
    </div>

    <div class="flex flex-col gap-2">
      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Budżet"
        :required="required.has('budgetCode')"
        hint="dokumenty kosztowe"
        :error="budgetCode.error"
      >
        <Input
          v-if="budgets === null"
          :id="id"
          v-model="budgetCode.value"
          name="budgetCode"
          placeholder="FIN-2026-01"
          autocomplete="off"
          maxlength="30"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          :class="DOCUMENT_FORM_INPUT_CLASS"
          @blur="budgetCode.onBlur"
        />
        <DocumentFilterSelect
          v-else
          :id="id"
          v-model="budgetCode.value"
          name="budgetCode"
          :options="budgetOptions"
          :placeholder="budgetPlaceholder"
          :disabled="budgetsStatus !== 'success' || budgets.length === 0"
          :required="required.has('budgetCode')"
          :class="budgetCheck?.exceeded ? '[&_select]:border-destructive' : undefined"
          :aria-invalid="invalid"
          :aria-describedby="describedBy(describedby, budgetCheck !== null && budgetInfoId)"
          @blur="budgetCode.onBlur"
        />
      </DocumentFormField>

      <p
        v-if="budgetCheck"
        :id="budgetInfoId"
        class="text-xs leading-4 text-eod-muted-foreground"
        data-testid="budget-info"
      >
        Pozostało
        <strong class="font-semibold text-eod-foreground">
          {{ formatMoney(budgetCheck.remaining, 'PLN') }}
        </strong>
        z {{ formatMoney(budgetCheck.limit, 'PLN') }}
        <template v-if="budgetCheck.exceededBy !== null">
          · przekroczenie o
          <strong class="font-semibold text-eod-status-rejected-foreground">
            {{ formatMoney(budgetCheck.exceededBy, 'PLN') }}
          </strong>
        </template>
        <template v-else-if="budgetCheck.after !== null">
          · po rejestracji
          <strong class="font-semibold text-eod-status-approved-foreground">
            {{ formatMoney(budgetCheck.after, 'PLN') }}
          </strong>
        </template>
      </p>
    </div>

    <template v-if="hasJustification">
      <div
        v-if="budgetCheck?.exceeded"
        role="status"
        class="flex flex-col gap-1 rounded-(--eod-radius-md) border border-eod-chart-warning/40 bg-eod-status-in-approval/40 px-4 py-3"
        data-testid="budget-overrun-alert"
      >
        <p class="text-[13px] leading-4 font-semibold text-eod-status-in-approval-foreground">
          Przekroczenie budżetu
        </p>
        <p class="text-xs leading-4 text-eod-status-in-approval-foreground">
          Wartość brutto dokumentu ({{ formatMoney(gross ?? 0, 'PLN') }}) przekracza dostępną kwotę
          budżetu. Podaj uzasadnienie — dokument trafi do dodatkowej akceptacji.
        </p>
      </div>

      <DocumentFormField
        v-slot="{ id, invalid, describedby }"
        label="Uzasadnienie przekroczenia"
        :hint="
          required.has('overrunJustification') ? undefined : 'jeśli dokument przekracza budżet'
        "
        :required="required.has('overrunJustification')"
        :error="overrunJustification.error"
      >
        <Textarea
          :id="id"
          v-model="overrunJustification.value"
          name="overrunJustification"
          rows="4"
          :maxlength="REJECT_REASON_MAX_LENGTH"
          :required="required.has('overrunJustification')"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          :class="DOCUMENT_FORM_TEXTAREA_CLASS"
          @blur="overrunJustification.onBlur"
        />
      </DocumentFormField>
    </template>
  </section>
</template>
