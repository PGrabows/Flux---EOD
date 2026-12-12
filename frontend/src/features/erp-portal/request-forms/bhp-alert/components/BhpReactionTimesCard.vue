<script setup lang="ts">
import ErpSectionCard from '../../../components/ui/ErpSectionCard.vue'
import type { BhpPriorityOption } from '../utils'

/**
 * „Czas reakcji wg priorytetu” (Figma): lista priorytet → termin; wiersz wybranego
 * priorytetu podświetlony (bursztyn, jak wybrana karta priorytetu).
 */
defineProps<{ options: readonly BhpPriorityOption[]; selected: string }>()
</script>

<template>
  <ErpSectionCard title="Czas reakcji wg priorytetu" data-testid="bhp-reaction-times">
    <dl class="flex flex-col gap-3.5">
      <div
        v-for="option in options"
        :key="option.value"
        :class="[
          'flex items-center justify-between gap-3 text-[13px] leading-4',
          option.value === selected
            ? 'rounded-(--eod-radius-sm) bg-eod-status-in-approval px-3 py-2 font-semibold text-eod-status-in-approval-foreground'
            : '',
        ]"
        :data-selected="option.value === selected"
        data-testid="bhp-reaction-time"
      >
        <dt :class="option.value === selected ? '' : 'text-eod-muted-foreground'">
          {{ option.label }}
          <span v-if="option.value === selected" class="sr-only">(wybrany priorytet)</span>
        </dt>
        <dd :class="option.value === selected ? '' : 'font-semibold text-eod-foreground'">
          {{ option.reactionTime }}
        </dd>
      </div>
    </dl>
  </ErpSectionCard>
</template>
