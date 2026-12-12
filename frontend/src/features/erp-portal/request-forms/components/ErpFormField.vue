<script setup lang="ts">
import { computed, useId, useSlots } from 'vue'

import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

import { ERP_FORM_ERROR_CLASS, ERP_FORM_NOTE_CLASS } from '../styles'
import { ERP_FORM_OPTIONAL_LABEL } from '../utils/text'

/**
 * Pole formularza wniosku: etykieta (Figma: 12 px medium) z oznaczeniem `*` (wymagane),
 * „· opcjonalnie” albo „· auto” (wyliczane, tylko do odczytu), kontrolka w slocie,
 * podpowiedź (`hint` – prop albo slot, np. licznik znaków) i komunikat błędu. Slot dostaje
 * `id` (powiązanie z etykietą), `labelId`, `invalid` i `describedby` (podpowiedź + błąd) –
 * kontrolka ustawia z nich `aria-invalid`/`aria-describedby` (fokus pierwszego błędu szuka
 * `[aria-invalid="true"]`).
 */
const props = withDefaults(
  defineProps<{
    label: string
    required?: boolean
    optional?: boolean
    /** Pole wyliczane („· auto”). */
    auto?: boolean
    error?: string
    /** Własne `id` kontrolki (domyślnie generowane). */
    id?: string
    /** Podpowiedź pod kontrolką (albo nad nią – `hintPlacement`). */
    hint?: string
    hintPlacement?: 'above' | 'below'
    /** Etykieta tylko dla czytników ekranu (np. gdy nazwę pola podaje tytuł sekcji). */
    labelHidden?: boolean
    /** Dodatkowe klasy podpowiedzi (np. licznik wyrównany do prawej). */
    hintClass?: string
  }>(),
  {
    required: false,
    optional: false,
    auto: false,
    error: undefined,
    id: undefined,
    hint: undefined,
    hintPlacement: 'below',
    labelHidden: false,
    hintClass: undefined,
  },
)

const slots = useSlots()
const generatedId = useId()
const labelId = useId()
const hintId = useId()
const errorId = useId()

const controlId = computed(() => props.id ?? generatedId)
const hasHint = computed(() => Boolean(props.hint || slots.hint))
const describedby = computed(
  () =>
    [hasHint.value ? hintId : '', props.error ? errorId : ''].filter(Boolean).join(' ') ||
    undefined,
)
// Podpowiedź nad kontrolką – odstęp jak między akapitem a polem w sekcji (14 px).
const hintClasses = computed(() =>
  cn(ERP_FORM_NOTE_CLASS, props.hintPlacement === 'above' && 'mb-2', props.hintClass),
)
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1.5" data-testid="erp-form-field">
    <Label
      :id="labelId"
      :for="controlId"
      :class="[
        'flex-wrap gap-[3px] text-xs leading-[15px] font-medium text-eod-foreground',
        labelHidden && 'sr-only',
      ]"
    >
      {{ label }}
      <span v-if="required" class="font-semibold text-destructive" aria-hidden="true">*</span>
      <span v-if="optional" class="font-normal text-eod-muted-foreground">
        · {{ ERP_FORM_OPTIONAL_LABEL }}
      </span>
      <span v-if="auto" class="text-[11px] leading-[13px] font-normal text-eod-muted-foreground">
        · auto
      </span>
    </Label>
    <p
      v-if="hasHint && hintPlacement === 'above'"
      :id="hintId"
      :class="hintClasses"
      data-testid="erp-form-hint"
    >
      <slot name="hint">{{ hint }}</slot>
    </p>
    <slot
      :id="controlId"
      :label-id="labelId"
      :invalid="error ? 'true' : undefined"
      :describedby="describedby"
    />
    <p
      v-if="hasHint && hintPlacement === 'below'"
      :id="hintId"
      :class="hintClasses"
      data-testid="erp-form-hint"
    >
      <slot name="hint">{{ hint }}</slot>
    </p>
    <p v-if="error" :id="errorId" :class="ERP_FORM_ERROR_CLASS" data-testid="erp-form-error">
      {{ error }}
    </p>
  </div>
</template>
