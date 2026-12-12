<script setup lang="ts">
import { PhoneIcon } from '@lucide/vue'

/**
 * Przypomnienie o numerze alarmowym w treści formularza – pod polem, które je wywołało
 * (priorytet „Krytyczny”, ktoś poszkodowany). Na mobile panel boczny jest pod formularzem,
 * więc sam panel nie wystarcza. Pojawienie się ogłasza region `aria-live` u rodzica.
 */
defineProps<{ alarmNumber: string; inspectorExtension: string; text: string }>()
</script>

<template>
  <div
    class="flex items-start gap-2.5 rounded-(--eod-radius-sm) border border-eod-status-rejected-foreground/30 bg-eod-status-rejected px-3.5 py-3 text-xs leading-[15px] text-eod-status-rejected-foreground"
    data-testid="bhp-emergency-notice"
  >
    <PhoneIcon class="mt-px size-3.5 shrink-0" :stroke-width="2" aria-hidden="true" />
    <p>
      <span class="font-semibold">{{ text }}</span>
      Najpierw zadzwoń pod
      <a :href="`tel:${alarmNumber}`" class="font-semibold underline underline-offset-2">
        {{ alarmNumber }}
      </a>
      i powiadom inspektora BHP:
      <a :href="`tel:${inspectorExtension}`" class="font-semibold underline underline-offset-2">
        wew. {{ inspectorExtension }}</a
      >.
    </p>
  </div>
</template>
