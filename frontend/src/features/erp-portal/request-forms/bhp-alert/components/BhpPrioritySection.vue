<script setup lang="ts">
import { ChevronDownIcon } from '@lucide/vue'
import { ref, useId } from 'vue'

import ErpFormSection from '../../components/ErpFormSection.vue'
import { ERP_FORM_ERROR_CLASS, ERP_FORM_ROW_CLASSES } from '../../styles'
import type { BhpPriorityOption } from '../utils'

/**
 * Sekcja „Priorytet” (Figma): cztery karty-radio (natywne `input type=radio` w `<label>` –
 * strzałki zmieniają wybór, Tab wchodzi do grupy raz), kropka koloru z mapy priorytetów,
 * wybrana karta – bursztyn. Dopisek „jak poważne jest zdarzenie?” to przycisk rozwijający
 * opis priorytetów z przykładami (disclosure – działa też dotykiem i z czytnikiem ekranu).
 * `aria-invalid` na radiach (fokus pierwszego błędu trafia do grupy). Slot – komunikat pod
 * grupą (np. przypomnienie o 112 przy „Krytyczny”).
 */
const props = defineProps<{
  modelValue: string
  options: readonly BhpPriorityOption[]
  error?: string
}>()

const emit = defineEmits<{ 'update:modelValue': [value: string]; blur: [] }>()

const name = `bhp-priority-${useId()}`
const errorId = useId()
const guideId = useId()
const descriptionId = (value: string) => `${name}-${value}-description`
const guideOpen = ref(false)

function onBlur(event: FocusEvent) {
  // Strzałki przenoszą fokus między radiami – „dotknięte” dopiero po wyjściu z grupy.
  const next = event.relatedTarget as HTMLElement | null
  if (next?.getAttribute('name') !== name) emit('blur')
}

function describedBy(value: string) {
  return [descriptionId(value), props.error ? errorId : ''].filter(Boolean).join(' ')
}
</script>

<template>
  <ErpFormSection title="Priorytet" data-testid="bhp-priority-section">
    <template #aside>
      <button
        type="button"
        class="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-(--eod-radius-xs) text-xs leading-[15px] font-medium text-eod-muted-foreground underline-offset-2 outline-none hover:text-eod-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        :aria-expanded="guideOpen"
        :aria-controls="guideId"
        data-testid="bhp-priority-guide-toggle"
        @click="guideOpen = !guideOpen"
      >
        jak poważne jest zdarzenie?
        <ChevronDownIcon
          :class="['size-3 transition-transform', guideOpen && 'rotate-180']"
          aria-hidden="true"
        />
      </button>
    </template>

    <div
      v-show="guideOpen"
      :id="guideId"
      class="rounded-(--eod-radius-sm) bg-eod-input px-3.5 py-3"
      data-testid="bhp-priority-guide"
    >
      <ul class="flex flex-col gap-2 text-xs leading-[15px] text-eod-muted-foreground">
        <li v-for="option in options" :key="option.value" class="flex items-start gap-2">
          <span
            :class="['mt-[3px] size-2.5 shrink-0 rounded-full', option.dotClass]"
            aria-hidden="true"
          />
          <span>
            <span class="font-semibold text-eod-foreground">{{ option.label }}</span>
            – {{ option.description }}; {{ option.examples }}. Reakcja: {{ option.reactionTime }}.
          </span>
        </li>
      </ul>
    </div>

    <div
      role="radiogroup"
      aria-label="Priorytet"
      aria-required="true"
      :class="ERP_FORM_ROW_CLASSES[4]"
      data-testid="bhp-priority-group"
    >
      <label
        v-for="option in options"
        :key="option.value"
        :class="[
          'flex min-w-0 cursor-pointer flex-col gap-1 rounded-(--eod-radius-md) transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
          option.value === modelValue
            ? 'border-2 border-eod-chart-warning bg-eod-status-in-approval px-[13px] py-[11px]'
            : [
                'border bg-eod-surface px-3.5 py-3 hover:bg-eod-input',
                error ? 'border-destructive' : 'border-eod-border',
              ],
        ]"
        :data-selected="option.value === modelValue"
        data-testid="bhp-priority-option"
      >
        <input
          type="radio"
          class="sr-only"
          :name="name"
          :value="option.value"
          :checked="option.value === modelValue"
          :aria-label="option.label"
          :aria-describedby="describedBy(option.value)"
          :aria-invalid="error ? 'true' : undefined"
          @change="emit('update:modelValue', option.value)"
          @blur="onBlur"
        />
        <span class="flex items-center gap-2">
          <span :class="['size-2.5 shrink-0 rounded-full', option.dotClass]" aria-hidden="true" />
          <span
            :class="[
              'text-[13px] leading-4 font-semibold',
              option.value === modelValue
                ? 'text-eod-status-in-approval-foreground'
                : 'text-eod-foreground',
            ]"
          >
            {{ option.label }}
          </span>
        </span>
        <span
          :id="descriptionId(option.value)"
          class="text-[11px] leading-[13px] text-eod-muted-foreground"
        >
          {{ option.description }}
        </span>
      </label>
    </div>

    <p v-if="error" :id="errorId" :class="ERP_FORM_ERROR_CLASS" data-testid="bhp-priority-error">
      {{ error }}
    </p>
    <slot />
  </ErpFormSection>
</template>
