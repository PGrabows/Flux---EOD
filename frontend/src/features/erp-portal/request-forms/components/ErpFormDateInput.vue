<script setup lang="ts">
import { CalendarIcon } from '@lucide/vue'

import { Input } from '@/components/ui/input'

import {
  ERP_FORM_CONTROL_CLASS,
  ERP_FORM_CONTROL_ICON_CLASS,
  ERP_FORM_DATE_PICKER_CLASS,
} from '../styles'

defineOptions({ inheritAttrs: false })

/**
 * Pole daty: natywne `type="date"` (wartość `yyyy-MM-dd`, picker i klawiatura przeglądarki)
 * z ikoną kalendarza z Figmy. Format wyświetlania zależy od języka przeglądarki
 * (pl: „03.12.2026”; Figma: „3 gru 2026”). Atrybuty (`min`, aria…) trafiają na `<input>`.
 * `max` domyślnie 9999-12-31 – bez niego przeglądarka pozwala wpisać rok sześciocyfrowy.
 */
withDefaults(defineProps<{ id?: string; modelValue: string; max?: string }>(), {
  id: undefined,
  max: '9999-12-31',
})

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <div class="relative">
    <Input
      :id="id"
      v-bind="$attrs"
      :model-value="modelValue"
      type="date"
      :max="max"
      :class="[ERP_FORM_CONTROL_CLASS, ERP_FORM_DATE_PICKER_CLASS, 'relative pr-9']"
      @update:model-value="emit('update:modelValue', String($event))"
    />
    <CalendarIcon :class="[ERP_FORM_CONTROL_ICON_CLASS, 'z-10']" aria-hidden="true" />
  </div>
</template>
