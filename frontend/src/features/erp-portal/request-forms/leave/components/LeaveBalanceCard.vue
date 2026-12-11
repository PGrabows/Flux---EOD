<script setup lang="ts">
import ErpSectionCard from '../../../components/ui/ErpSectionCard.vue'
import type { LeaveBalanceSummary } from '../utils'

/**
 * Panel „Saldo urlopu” (Figma 138:538): dostępne dni, ten wniosek (z linią pod spodem) i wyróżniony wynik
 * „Pozostanie po akceptacji” (niebieski; po przekroczeniu salda – czerwony). Wynik ogłaszany
 * czytnikom ekranu przy zmianie dat.
 */
defineProps<{ summary: LeaveBalanceSummary }>()
</script>

<template>
  <ErpSectionCard title="Saldo urlopu" data-testid="leave-balance">
    <template #header-aside>
      <p class="shrink-0 text-xs leading-[15px] font-medium text-eod-muted-foreground">
        {{ summary.year }}
      </p>
    </template>
    <dl class="flex flex-col gap-3.5 text-[13px] leading-4">
      <div class="flex items-center justify-between gap-3">
        <dt class="text-eod-muted-foreground">Dostępne dni</dt>
        <dd class="font-semibold text-eod-foreground tabular-nums" data-testid="leave-available">
          {{ summary.available }}
        </dd>
      </div>
      <div class="flex items-center justify-between gap-3 border-b border-eod-border pb-3.5">
        <dt class="text-eod-muted-foreground">Ten wniosek</dt>
        <dd class="font-semibold text-eod-foreground tabular-nums" data-testid="leave-request">
          {{ summary.request }}
        </dd>
      </div>
      <div
        :class="[
          'flex items-center justify-between gap-3 rounded-(--eod-radius-md) px-3.5 py-3',
          summary.exceeded
            ? 'bg-eod-status-rejected text-eod-status-rejected-foreground'
            : 'bg-eod-primary-soft text-eod-primary-text',
        ]"
        aria-live="polite"
        data-testid="leave-remaining"
        :data-exceeded="summary.exceeded"
      >
        <dt class="font-semibold">Pozostanie po akceptacji</dt>
        <dd class="text-[15px] leading-[18px] font-bold tabular-nums">{{ summary.remaining }}</dd>
      </div>
    </dl>
  </ErpSectionCard>
</template>
