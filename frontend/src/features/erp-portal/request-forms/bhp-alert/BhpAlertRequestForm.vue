<script setup lang="ts">
import { computed, watch } from 'vue'

import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

import ErpFileDropzone from '../components/ErpFileDropzone.vue'
import ErpFormChips from '../components/ErpFormChips.vue'
import ErpFormDateInput from '../components/ErpFormDateInput.vue'
import ErpFormField from '../components/ErpFormField.vue'
import ErpFormSection from '../components/ErpFormSection.vue'
import ErpFormSelect from '../components/ErpFormSelect.vue'
import ErpProcessSteps from '../components/ErpProcessSteps.vue'
import ErpRequestFormLayout from '../components/ErpRequestFormLayout.vue'
import { useErpFormField, useErpRequestForm } from '../composables/useErpRequestForm'
import type { ErpRequestFormComponentProps } from '../registry'
import { ERP_FORM_CONTROL_CLASS, ERP_FORM_ROW_CLASSES, ERP_FORM_TEXTAREA_CLASS } from '../styles'
import { createErpServerClock } from '../utils/clock'
import { toErpFormOptions } from '../utils/options'
import { toErpFormStatus } from '../utils/status'
import { useBhpAlertFormContextQuery } from './api'
import BhpEmergencyCard from './components/BhpEmergencyCard.vue'
import BhpEmergencyNotice from './components/BhpEmergencyNotice.vue'
import BhpPrioritySection from './components/BhpPrioritySection.vue'
import BhpReactionTimesCard from './components/BhpReactionTimesCard.vue'
import {
  BHP_DESCRIPTION_MAX_LENGTH,
  BHP_LOCATION_MAX_LENGTH,
  type BhpAlertSchemaContext,
  createBhpAlertFormSchema,
  createEmptyBhpAlertForm,
  getBhpMinDate,
  toBhpLocalParts,
} from './schemas'
import {
  BHP_INJURED_OPTIONS,
  BHP_ONGOING_OPTIONS,
  BHP_SUBMIT_LABEL,
  isBhpEmergency,
  toBhpAlertPayload,
  toBhpPeopleOptions,
  toBhpPriorityOptions,
  toBhpProcessSteps,
} from './utils'

/**
 * „Alert BHP” (Figma 139:572): co i gdzie, kiedy zauważono, priorytet (karty-radio), osoby
 * i załączniki; w panelu bocznym numer alarmowy, kroki po zgłoszeniu i czasy reakcji
 * (podświetlony wybrany priorytet). „Teraz” dla kontroli daty/godziny zdarzenia – chwila
 * serwera (`asOf`) przesuwana zegarem klienta. Priorytet „Krytyczny” albo poszkodowani –
 * wyróżniony komunikat 112 (panel i przypomnienie pod polem).
 */
const props = defineProps<ErpRequestFormComponentProps>()

const contextQuery = useBhpAlertFormContextQuery()
const context = computed(() => contextQuery.data.value)

const EMPTY_CONTEXT: BhpAlertSchemaContext = {
  eventTypes: [],
  areas: [],
  people: [],
  reporter: { id: '', name: '' },
}
const now = computed(() =>
  context.value
    ? createErpServerClock(context.value.asOf, contextQuery.dataUpdatedAt.value)
    : () => new Date(),
)

// Zgłaszający (z serwera) od razu na liście osób – ustawiany raz, po wczytaniu.
const { values, controller, validateField } = useErpRequestForm({
  type: props.type,
  schema: () => createBhpAlertFormSchema(context.value ?? EMPTY_CONTEXT, () => now.value()),
  context,
  initialValues: createEmptyBhpAlertForm,
  toPayload: toBhpAlertPayload,
  toDraftPayload: ({ attachments, ...rest }) => ({ values: rest, files: attachments }),
  submittedMessage: (result) => `Wysłano alert ${result.number}.`,
})

const eventType = useErpFormField('eventType')
const description = useErpFormField('description')
const area = useErpFormField('area')
const location = useErpFormField('location')
const date = useErpFormField('date')
const time = useErpFormField('time')
const ongoing = useErpFormField('ongoing')
const priority = useErpFormField('priority')
const people = useErpFormField<string[]>('people')
const injured = useErpFormField('injured')
const attachments = useErpFormField<File[]>('attachments')

// Godzina w przyszłości zależy od daty – błąd przy „Godzina” odświeżany po zmianie daty.
watch(
  () => values.date,
  () => {
    if (time.error !== undefined || values.time) void validateField('time')
  },
)

const eventTypeOptions = computed(() => toErpFormOptions(context.value?.eventTypes ?? []))
const areaOptions = computed(() => toErpFormOptions(context.value?.areas ?? []))
const peopleOptions = computed(() => (context.value ? toBhpPeopleOptions(context.value) : []))
const priorityOptions = computed(() => (context.value ? toBhpPriorityOptions(context.value) : []))
const processSteps = computed(() => (context.value ? toBhpProcessSteps(context.value) : []))
const lockedPeople = computed(() => (context.value ? [context.value.reporter.id] : []))

// Zakres pola daty: rok wstecz – dziś serwera (podpowiedź pickera; walidację robi schemat).
const minDate = computed(() => (context.value ? getBhpMinDate(now.value()) : undefined))
const maxDate = computed(() => (context.value ? toBhpLocalParts(now.value()).day : undefined))

const emergency = computed(() => isBhpEmergency(values))

const status = computed(() => toErpFormStatus(contextQuery))
</script>

<template>
  <ErpRequestFormLayout
    :controller="controller"
    subtitle="Zgłoś zagrożenie lub zdarzenie w miejscu pracy. Pola oznaczone * są obowiązkowe."
    :submit-label="BHP_SUBMIT_LABEL"
    :status="status"
    @retry="contextQuery.refetch()"
  >
    <ErpFormSection title="Co i gdzie">
      <ErpFormField
        v-slot="{ id, invalid, describedby }"
        label="Rodzaj zdarzenia"
        required
        :error="eventType.error"
      >
        <ErpFormSelect
          :id="id"
          v-model="eventType.value"
          name="eventType"
          :options="eventTypeOptions"
          placeholder="Wybierz rodzaj zdarzenia"
          aria-required="true"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          @blur="eventType.onBlur"
        />
      </ErpFormField>

      <ErpFormField
        v-slot="{ id, invalid, describedby }"
        label="Opis zdarzenia"
        required
        :error="description.error"
      >
        <Textarea
          :id="id"
          v-model="description.value"
          name="description"
          rows="4"
          required
          :maxlength="BHP_DESCRIPTION_MAX_LENGTH"
          placeholder="Co się stało lub co zagraża? Np. śliska podłoga, brak oznakowania."
          :class="ERP_FORM_TEXTAREA_CLASS"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          @blur="description.onBlur"
        />
      </ErpFormField>

      <div :class="ERP_FORM_ROW_CLASSES[2]">
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Budynek / obszar"
          required
          :error="area.error"
        >
          <ErpFormSelect
            :id="id"
            v-model="area.value"
            name="area"
            :options="areaOptions"
            placeholder="Wybierz budynek lub obszar"
            aria-required="true"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="area.onBlur"
          />
        </ErpFormField>
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Dokładne miejsce"
          optional
          :error="location.error"
        >
          <Input
            :id="id"
            v-model="location.value"
            name="location"
            :maxlength="BHP_LOCATION_MAX_LENGTH"
            placeholder="np. wejście główne, przy stanowisku 12"
            :class="ERP_FORM_CONTROL_CLASS"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="location.onBlur"
          />
        </ErpFormField>
      </div>
    </ErpFormSection>

    <ErpFormSection title="Kiedy zauważono">
      <div :class="ERP_FORM_ROW_CLASSES[3]">
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Data"
          required
          :error="date.error"
        >
          <ErpFormDateInput
            :id="id"
            v-model="date.value"
            name="date"
            :min="minDate"
            :max="maxDate"
            required
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="date.onBlur"
          />
        </ErpFormField>
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Godzina"
          required
          :error="time.error"
        >
          <Input
            :id="id"
            v-model="time.value"
            name="time"
            type="time"
            required
            :class="ERP_FORM_CONTROL_CLASS"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="time.onBlur"
          />
        </ErpFormField>
        <ErpFormField
          v-slot="{ id, invalid, describedby }"
          label="Czy zagrożenie nadal występuje"
          required
          :error="ongoing.error"
        >
          <ErpFormSelect
            :id="id"
            v-model="ongoing.value"
            name="ongoing"
            :options="BHP_ONGOING_OPTIONS"
            placeholder="Wybierz odpowiedź"
            aria-required="true"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            @blur="ongoing.onBlur"
          />
        </ErpFormField>
      </div>
    </ErpFormSection>

    <BhpPrioritySection
      v-model="priority.value"
      :options="priorityOptions"
      :error="priority.error"
      @blur="priority.onBlur"
    >
      <div aria-live="polite" class="empty:-mt-3.5">
        <BhpEmergencyNotice
          v-if="context && priority.value === 'critical'"
          :alarm-number="context.emergency.alarmNumber"
          :inspector-extension="context.emergency.inspectorExtension"
          text="Bezpośrednie zagrożenie zdrowia lub życia?"
        />
      </div>
    </BhpPrioritySection>

    <ErpFormSection title="Osoby">
      <ErpFormField
        v-slot="{ id, labelId, invalid, describedby }"
        label="Kto brał udział lub był świadkiem"
        required
        :error="people.error"
      >
        <ErpFormChips
          :id="id"
          v-model="people.value"
          name="people"
          :labelledby="labelId"
          :options="peopleOptions"
          :locked="lockedPeople"
          add-label="Dodaj osobę"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          @blur="people.onBlur"
        />
      </ErpFormField>
      <ErpFormField
        v-slot="{ id, invalid, describedby }"
        label="Czy ktoś został poszkodowany"
        required
        :error="injured.error"
      >
        <ErpFormSelect
          :id="id"
          v-model="injured.value"
          name="injured"
          :options="BHP_INJURED_OPTIONS"
          placeholder="Wybierz odpowiedź"
          aria-required="true"
          :aria-invalid="invalid"
          :aria-describedby="describedby"
          @blur="injured.onBlur"
        />
      </ErpFormField>
      <div aria-live="polite" class="empty:-mt-3.5">
        <BhpEmergencyNotice
          v-if="context && injured.value === 'yes'"
          :alarm-number="context.emergency.alarmNumber"
          :inspector-extension="context.emergency.inspectorExtension"
          text="Ktoś potrzebuje pomocy?"
        />
      </div>
    </ErpFormSection>

    <ErpFormSection title="Zdjęcia i dokumenty" optional>
      <ErpFileDropzone
        v-model="attachments.value"
        name="attachments"
        :error="attachments.error"
        @blur="attachments.onBlur"
      />
    </ErpFormSection>

    <template #aside>
      <BhpEmergencyCard
        v-if="context"
        :alarm-number="context.emergency.alarmNumber"
        :inspector-extension="context.emergency.inspectorExtension"
        :emphasized="emergency"
      />
      <ErpProcessSteps title="Po zgłoszeniu" :steps="processSteps" />
      <BhpReactionTimesCard :options="priorityOptions" :selected="priority.value" />
    </template>
  </ErpRequestFormLayout>
</template>
