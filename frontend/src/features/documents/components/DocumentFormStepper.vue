<script setup lang="ts">
import { useId } from 'vue'

import { EOD_CARD_CLASS } from '@/shared/styles/eod'

import type { DocumentFormStep } from '../documentFormSchema'
import { DOCUMENT_FORM_CARD_META_CLASS, DOCUMENT_FORM_CARD_TITLE_CLASS } from '../styles'
import type { WorkflowStepState } from '../types'
import DocumentStepMarker from './DocumentStepMarker.vue'

defineProps<{
  steps: readonly DocumentFormStep[]
  /** Indeks bieżącego kroku (0…steps.length − 1). */
  current: number
}>()

const titleId = useId()

/** Kreator nie ma stanu „odrzucony” – stany jak w obiegu dokumentu. */
type StepState = Exclude<WorkflowStepState, 'rejected'>

const stateOf = (index: number, current: number): StepState =>
  index < current ? 'completed' : index === current ? 'current' : 'pending'

const STATUS_LABELS: Record<StepState, string> = {
  completed: 'Uzupełniono',
  current: 'W trakcie',
  pending: 'Do uzupełnienia',
}

/** Pełne, statyczne nazwy klas – Tailwind musi je znaleźć w kodzie źródłowym. */
const STATUS_CLASSES: Record<StepState, string> = {
  completed: 'text-eod-muted-foreground',
  current: 'font-semibold text-eod-status-in-approval-foreground',
  pending: 'text-eod-muted-foreground',
}
</script>

<template>
  <section :aria-labelledby="titleId" :class="[EOD_CARD_CLASS, 'flex flex-col gap-4 p-5']">
    <div class="flex items-center gap-4">
      <h2 :id="titleId" :class="DOCUMENT_FORM_CARD_TITLE_CLASS">Rejestracja dokumentu</h2>
      <div class="flex-1" />
      <p :class="DOCUMENT_FORM_CARD_META_CLASS" data-testid="form-step-counter">
        Krok {{ current + 1 }} z {{ steps.length }}
      </p>
    </div>

    <!-- Na wąskich ekranach kroki przewijają się poziomo zamiast się ściskać. -->
    <div class="-mx-1 overflow-x-auto px-1">
      <ol class="flex min-w-[560px] items-start">
        <li
          v-for="(step, index) in steps"
          :key="step.id"
          class="flex min-w-0 flex-1 flex-col gap-2"
          :data-state="stateOf(index, current)"
          :aria-current="index === current ? 'step' : undefined"
          data-testid="form-step"
        >
          <DocumentStepMarker
            :state="stateOf(index, current)"
            :number="index + 1"
            :is-last="index === steps.length - 1"
          />

          <div class="flex flex-col gap-0.5 pr-2 break-words">
            <p
              :class="[
                'text-xs leading-[15px] font-semibold',
                index > current ? 'text-eod-muted-foreground' : 'text-eod-foreground',
              ]"
            >
              <span class="sr-only">Krok {{ index + 1 }}: </span>{{ step.title }}
            </p>
            <p class="text-[11px] leading-[13px] text-eod-muted-foreground">
              {{ step.description }}
            </p>
            <p
              :class="['text-[11px] leading-[13px]', STATUS_CLASSES[stateOf(index, current)]]"
              data-testid="form-step-status"
            >
              {{ STATUS_LABELS[stateOf(index, current)] }}
            </p>
          </div>
        </li>
      </ol>
    </div>
  </section>
</template>
