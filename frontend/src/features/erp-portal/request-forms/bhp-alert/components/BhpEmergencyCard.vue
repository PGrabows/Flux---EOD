<script setup lang="ts">
import { useId } from 'vue'

/**
 * Czerwona karta „Zagrożenie życia lub zdrowia?” (Figma: panel boczny Alert BHP) – numer
 * alarmowy i wewnętrzny inspektora BHP jako linki `tel:`. `emphasized` (priorytet
 * „Krytyczny” lub poszkodowani) – grubsza ramka i wyraźniejsze wezwanie do telefonu.
 */
withDefaults(
  defineProps<{ alarmNumber: string; inspectorExtension: string; emphasized?: boolean }>(),
  { emphasized: false },
)

const titleId = useId()
</script>

<template>
  <section
    :aria-labelledby="titleId"
    :class="[
      'flex flex-col gap-1.5 rounded-(--eod-radius-lg) bg-eod-status-rejected px-5 py-[18px] text-eod-status-rejected-foreground',
      emphasized
        ? 'border-2 border-eod-status-rejected-foreground px-[19px] py-[17px]'
        : 'border border-eod-status-rejected-foreground/30',
    ]"
    :data-emphasized="emphasized"
    data-testid="bhp-emergency-card"
  >
    <h2 :id="titleId" class="text-sm leading-[17px] font-semibold">
      Zagrożenie życia lub zdrowia?
    </h2>
    <p class="text-xs leading-[15px]">
      Zadzwoń pod numer alarmowy
      <a :href="`tel:${alarmNumber}`" class="font-semibold underline underline-offset-2">{{
        alarmNumber
      }}</a>
      i powiadom inspektora BHP:
      <a :href="`tel:${inspectorExtension}`" class="font-semibold underline underline-offset-2"
        >wew. {{ inspectorExtension }}</a
      >. Alert uzupełnisz później.
    </p>
  </section>
</template>
