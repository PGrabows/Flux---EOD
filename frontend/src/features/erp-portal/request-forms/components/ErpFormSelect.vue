<script setup lang="ts">
import type { AcceptableValue } from 'reka-ui'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import { ERP_FORM_CONTROL_CLASS } from '../styles'
import type { ErpFormOption } from '../types'

defineOptions({ inheritAttrs: false })

/**
 * Lista wyboru formularza (shadcn-vue Select / Reka UI) w stylu pola z Figmy: 40 px, chevron
 * 14 px. Atrybuty (`aria-invalid`, `aria-describedby`, `name`…) trafiają na przycisk listy;
 * `id` – też na przycisk (etykieta `<label for>`). Pusty tekst = brak wyboru (placeholder).
 * `blur` – po zamknięciu listy (pole „dotknięte” dopiero po wyborze, nie przy otwarciu).
 * Lista niemodalna – nie „połyka” pierwszego kliknięcia poza nią.
 */
const props = withDefaults(
  defineProps<{
    id?: string
    modelValue: string
    options: readonly ErpFormOption[]
    placeholder?: string
    disabled?: boolean
  }>(),
  { id: undefined, placeholder: 'Wybierz', disabled: false },
)

const emit = defineEmits<{ 'update:modelValue': [value: string]; blur: [] }>()

function onUpdate(value: AcceptableValue) {
  emit('update:modelValue', typeof value === 'string' ? value : '')
}

function onOpenChange(open: boolean) {
  if (!open) emit('blur')
}
</script>

<template>
  <Select
    :model-value="props.modelValue || undefined"
    :disabled="disabled"
    @update:model-value="onUpdate"
    @update:open="onOpenChange"
  >
    <SelectTrigger
      :id="id"
      v-bind="$attrs"
      :class="[
        ERP_FORM_CONTROL_CLASS,
        'gap-[9px] pr-[13px] data-[size=default]:h-10 data-placeholder:text-eod-muted-foreground dark:hover:bg-eod-surface [&_svg]:size-3.5 [&_svg]:text-eod-muted-foreground',
      ]"
      data-testid="erp-form-select"
    >
      <SelectValue :placeholder="placeholder" class="min-w-0 truncate" />
    </SelectTrigger>
    <!-- Niemodalna lista: bez blokady przewijania i `pointer-events: none` na body – pierwsze
    kliknięcie poza listą zamyka ją i trafia w kliknięty element (np. kolejne pole). -->
    <SelectContent
      position="popper"
      :body-lock="false"
      :disable-outside-pointer-events="false"
      class="max-h-72 w-(--reka-select-trigger-width) rounded-(--eod-radius-sm) border border-eod-border bg-eod-surface p-1 text-eod-foreground shadow-md ring-0"
    >
      <SelectItem
        v-for="option in options"
        :key="option.value"
        :value="option.value"
        class="rounded-(--eod-radius-xs) py-2 pl-2.5 text-[13px] leading-4 focus:bg-eod-neutral focus:text-eod-foreground"
      >
        {{ option.label }}
      </SelectItem>
    </SelectContent>
  </Select>
</template>
