<script setup lang="ts">
import { CheckIcon, XIcon } from '@lucide/vue'
import { computed, useId } from 'vue'

import { EOD_CARD_CLASS } from '@/shared/styles/eod'

import { WORKFLOW_STEP_STATE_LABELS } from '../constants'
import type { WorkflowStep } from '../types'
import { formatDateTimeShort, formatDayMonth } from '../utils/format'
import { getWorkflowProgress } from '../utils/workflow'

const props = defineProps<{ steps: readonly WorkflowStep[] }>()

const titleId = useId()

const progress = computed(() => getWorkflowProgress(props.steps))

const ICON_PROPS = { size: 14, strokeWidth: 2, absoluteStrokeWidth: true } as const

function stepMeta(step: WorkflowStep): string {
  switch (step.state) {
    case 'completed':
      return step.completedAt ? formatDateTimeShort(step.completedAt) : ''
    case 'current':
      return step.startedAt ? `W toku od ${formatDayMonth(step.startedAt)}` : 'W toku'
    case 'rejected':
      return step.completedAt ? `Odrzucono ${formatDayMonth(step.completedAt)}` : 'Odrzucono'
    case 'pending':
      return 'Oczekuje'
  }
}

/** Pełne, statyczne nazwy klas – Tailwind musi je znaleźć w kodzie źródłowym. */
const META_CLASSES: Record<WorkflowStep['state'], string> = {
  completed: 'font-normal text-eod-muted-foreground',
  current: 'font-semibold text-eod-status-in-approval-foreground',
  rejected: 'font-semibold text-eod-status-rejected-foreground',
  pending: 'font-normal text-eod-muted-foreground',
}
</script>

<template>
  <section :aria-labelledby="titleId" :class="[EOD_CARD_CLASS, 'flex flex-col gap-4 p-5']">
    <div class="flex items-center gap-4">
      <h2 :id="titleId" class="text-sm leading-[17px] font-semibold text-eod-foreground">
        Przebieg obiegu dokumentu
      </h2>
      <div class="flex-1" />
      <p class="text-xs leading-[15px] font-medium text-eod-muted-foreground">
        {{ progress.label }}
      </p>
    </div>

    <!-- Na wąskich ekranach oś czasu przewija się poziomo zamiast ściskać etapy. -->
    <div class="-mx-1 overflow-x-auto px-1">
      <ol class="flex min-w-[600px] items-start" data-testid="workflow-steps">
        <li
          v-for="(step, index) in steps"
          :key="step.id"
          class="flex min-w-0 flex-1 flex-col gap-2"
          :data-state="step.state"
          :aria-current="step.state === 'current' ? 'step' : undefined"
          data-testid="workflow-step"
        >
          <div class="flex items-center" aria-hidden="true">
            <span
              v-if="step.state === 'completed'"
              class="flex size-7 shrink-0 items-center justify-center rounded-full bg-eod-primary text-eod-primary-foreground"
            >
              <CheckIcon v-bind="ICON_PROPS" class="size-3.5" />
            </span>
            <span
              v-else-if="step.state === 'current'"
              class="flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-eod-primary bg-eod-surface"
            >
              <span class="size-2.5 rounded-full bg-eod-primary" />
            </span>
            <span
              v-else-if="step.state === 'rejected'"
              class="flex size-7 shrink-0 items-center justify-center rounded-full bg-eod-status-rejected text-eod-status-rejected-foreground"
            >
              <XIcon v-bind="ICON_PROPS" class="size-3.5" />
            </span>
            <span
              v-else
              class="flex size-7 shrink-0 items-center justify-center rounded-full border border-eod-border bg-eod-neutral text-xs leading-[15px] font-semibold text-eod-muted-foreground"
            >
              {{ index + 1 }}
            </span>
            <span
              v-if="index < steps.length - 1"
              :class="[
                'h-0.5 min-w-px flex-1',
                step.state === 'completed' ? 'bg-eod-primary' : 'bg-eod-border',
              ]"
            />
          </div>

          <div class="flex flex-col gap-0.5 pr-2 break-words">
            <p
              :class="[
                'text-xs leading-[15px] font-semibold',
                step.state === 'pending' ? 'text-eod-muted-foreground' : 'text-eod-foreground',
              ]"
            >
              <span class="sr-only">Etap {{ index + 1 }}: </span>{{ step.name }}
              <span class="sr-only">({{ WORKFLOW_STEP_STATE_LABELS[step.state] }})</span>
            </p>
            <p class="text-[11px] leading-[13px] text-eod-muted-foreground">
              {{ step.assignee }}
            </p>
            <p
              :class="['text-[11px] leading-[13px]', META_CLASSES[step.state]]"
              data-testid="workflow-step-meta"
            >
              {{ stepMeta(step) }}
            </p>
          </div>
        </li>
      </ol>
    </div>
  </section>
</template>
