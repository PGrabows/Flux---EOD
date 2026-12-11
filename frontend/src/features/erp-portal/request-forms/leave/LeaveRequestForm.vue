<script setup lang="ts">
import { computed, watch } from 'vue'

import { Textarea } from '@/components/ui/textarea'

import ErpFormDateInput from '../components/ErpFormDateInput.vue'
import ErpFormField from '../components/ErpFormField.vue'
import ErpFormReadonly from '../components/ErpFormReadonly.vue'
import ErpFormSection from '../components/ErpFormSection.vue'
import ErpFormSelect from '../components/ErpFormSelect.vue'
import ErpProcessSteps from '../components/ErpProcessSteps.vue'
import ErpRequestFormLayout from '../components/ErpRequestFormLayout.vue'
import { useErpFormField, useErpRequestForm } from '../composables/useErpRequestForm'
import type { ErpRequestFormComponentProps } from '../registry'
import { ERP_FORM_ROW_CLASSES, ERP_FORM_TEXTAREA_CLASS } from '../styles'
import { toErpFormStatus } from '../utils/status'
import { useLeaveFormContextQuery } from './api'
import LeaveBalanceCard from './components/LeaveBalanceCard.vue'
import {
  createEmptyLeaveForm,
  createLeaveFormSchema,
  LEAVE_NOTES_MAX_LENGTH,
  type LeaveFormContext,
} from './schemas'
import {
  formatLeaveEmployee,
  getLeaveBalanceSummary,
  getLeaveWorkdays,
  LEAVE_SUBMIT_LABEL,
  toLeaveApprovalSteps,
  toLeaveTypeOptions,
  toSubstituteOptions,
} from './utils'

/**
 * „Wniosek urlopowy” (Figma 138:174): termin i rodzaj urlopu, zastępstwo i uwagi; w panelu
 * bocznym saldo urlopu i przebieg akceptacji. Liczba dni roboczych i osoba akceptująca –
 * wyliczane („· auto”). Wartości startowe puste (poza rodzajem „Urlop wypoczynkowy”) – Figma
 * pokazuje stan wypełniony.
 */
const props = defineProps<ErpRequestFormComponentProps>()

const contextQuery = useLeaveFormContextQuery()

const EMPTY_CONTEXT: Pick<LeaveFormContext, 'balance' | 'holidays' | 'leaveTypes' | 'substitutes'> =
  { balance: { year: 0, availableDays: 0 }, holidays: [], leaveTypes: [], substitutes: [] }
const context = computed(() => contextQuery.data.value)

// Domyślny rodzaj urlopu zależy od listy z serwera – ustawiany raz, po wczytaniu.
const { values, controller, validateField } = useErpRequestForm({
  type: props.type,
  schema: () => createLeaveFormSchema(context.value ?? EMPTY_CONTEXT),
  context,
  initialValues: createEmptyLeaveForm,
  toPayload: (formValues) => ({
    values: {
      ...formValues,
      // Podgląd klienta – wiążącą liczbę dni wylicza serwer kadr.
      workdays: getLeaveWorkdays(formValues, context.value?.holidays ?? []),
      approverId: context.value?.approver.id,
    },
  }),
})

const leaveType = useErpFormField('leaveType')
const startDate = useErpFormField('startDate')
const endDate = useErpFormField('endDate')
const substituteId = useErpFormField('substituteId')
const notes = useErpFormField('notes')

// Błędy zakresu dat i salda są przy „Data do” – odświeżane po zmianie daty od / rodzaju.
watch([() => values.startDate, () => values.leaveType], () => {
  if (endDate.error !== undefined || values.endDate) void validateField('endDate')
})

const leaveTypeOptions = computed(() => (context.value ? toLeaveTypeOptions(context.value) : []))
const substituteOptions = computed(() => (context.value ? toSubstituteOptions(context.value) : []))
const approvalSteps = computed(() => (context.value ? toLeaveApprovalSteps(context.value) : []))
const workdays = computed(() => getLeaveWorkdays(values, context.value?.holidays ?? []))
const balance = computed(() =>
  context.value
    ? getLeaveBalanceSummary(context.value.balance, values.leaveType ?? '', workdays.value)
    : null,
)

const status = computed(() => toErpFormStatus(contextQuery))
</script>

<template>
  <ErpRequestFormLayout
    :controller="controller"
    subtitle="Wypełnij dane wniosku. Pola oznaczone * są obowiązkowe."
    :submit-label="LEAVE_SUBMIT_LABEL"
    :status="status"
    @retry="contextQuery.refetch()"
  >
    <ErpFormSection title="Termin i rodzaj urlopu">
      <ErpFormField
        v-slot="{ id, invalid, describedby }"
        label="Rodzaj urlopu"
        required
        :error="leaveType.error"
      >
        <ErpFormSelect
          :id="id"
          v-model="leaveType.value"
          name="leaveType"
          :options="leaveTypeOptions"
          placeholder="Wybierz rodzaj urlopu"
          aria-required="true"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          @blur="leaveType.onBlur"
        />
      </ErpFormField>

      <div :class="ERP_FORM_ROW_CLASSES[3]">
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Data od"
          required
          :error="startDate.error"
        >
          <ErpFormDateInput
            :id="id"
            v-model="startDate.value"
            name="startDate"
            required
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="startDate.onBlur"
          />
        </ErpFormField>
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Data do"
          required
          :error="endDate.error"
        >
          <ErpFormDateInput
            :id="id"
            v-model="endDate.value"
            name="endDate"
            :min="startDate.value || undefined"
            required
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="endDate.onBlur"
          />
        </ErpFormField>
        <ErpFormField v-slot="{ id }" label="Liczba dni roboczych" auto>
          <ErpFormReadonly :id="id" :value="workdays" data-testid="leave-workdays" />
        </ErpFormField>
      </div>
    </ErpFormSection>

    <ErpFormSection title="Zastępstwo i uwagi">
      <div :class="ERP_FORM_ROW_CLASSES[2]">
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Zastępca"
          required
          :error="substituteId.error"
        >
          <ErpFormSelect
            :id="id"
            v-model="substituteId.value"
            name="substituteId"
            :options="substituteOptions"
            placeholder="Wybierz zastępcę"
            aria-required="true"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="substituteId.onBlur"
          />
        </ErpFormField>
        <ErpFormField v-slot="{ id }" label="Osoba akceptująca" auto>
          <ErpFormReadonly
            :id="id"
            :value="context ? formatLeaveEmployee(context.approver) : null"
            data-testid="leave-approver"
          />
        </ErpFormField>
      </div>

      <ErpFormField
        v-slot="{ id, invalid, describedby }"
        label="Uwagi"
        optional
        :error="notes.error"
      >
        <Textarea
          :id="id"
          v-model="notes.value"
          name="notes"
          rows="4"
          :maxlength="LEAVE_NOTES_MAX_LENGTH"
          :class="ERP_FORM_TEXTAREA_CLASS"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          @blur="notes.onBlur"
        />
      </ErpFormField>
    </ErpFormSection>

    <template #aside>
      <LeaveBalanceCard v-if="balance" :summary="balance" />
      <ErpProcessSteps :steps="approvalSteps" />
    </template>
  </ErpRequestFormLayout>
</template>
