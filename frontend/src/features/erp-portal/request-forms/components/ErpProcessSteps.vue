<script setup lang="ts">
import ErpSectionCard from '../../components/ui/ErpSectionCard.vue'
import type { ErpProcessStep } from '../types'

/**
 * Panel kroków procesu (Figma: „Przebieg akceptacji”, „Jak oceniamy pomysły”, „Po
 * zgłoszeniu”): numerowana lista, pierwszy krok – bieżący („Ty — …”, znacznik w kolorze
 * akcentu), kolejne – szare. Pierwszy krok buduje `createErpOwnStep`.
 */
withDefaults(defineProps<{ title?: string; steps: readonly ErpProcessStep[] }>(), {
  title: 'Przebieg akceptacji',
})
</script>

<template>
  <ErpSectionCard :title="title" data-testid="erp-process-steps">
    <ol class="flex flex-col gap-3.5">
      <li
        v-for="(step, index) in steps"
        :key="`${index}-${step.title}`"
        class="flex items-start gap-3"
        :aria-current="index === 0 ? 'step' : undefined"
        data-testid="erp-process-step"
      >
        <span
          :class="[
            'flex size-6 shrink-0 items-center justify-center rounded-full text-xs leading-[15px] font-semibold tabular-nums',
            index === 0
              ? 'bg-eod-primary text-eod-primary-foreground'
              : 'bg-eod-neutral text-eod-muted-foreground',
          ]"
          aria-hidden="true"
        >
          {{ index + 1 }}
        </span>
        <div class="flex min-w-0 flex-col gap-0.5">
          <p class="text-[13px] leading-4 font-semibold text-eod-foreground">{{ step.title }}</p>
          <p v-if="step.description" class="text-xs leading-[15px] text-eod-muted-foreground">
            {{ step.description }}
          </p>
        </div>
      </li>
    </ol>
  </ErpSectionCard>
</template>
