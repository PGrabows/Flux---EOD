<script setup lang="ts">
import { FileTextIcon, SearchXIcon, XIcon } from '@lucide/vue'

import { Button } from '@/components/ui/button'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import { MY_CENTER_BUTTON_SIZE_CLASS, MY_CENTER_CARD_CLASS } from '../styles'

defineProps<{
  /**
   * `empty` – brak jakichkolwiek spraw („Wszystko pod kontrolą”, Figma);
   * `no-results` – filtr lub wyszukiwanie nie zwróciły spraw.
   */
  variant: 'empty' | 'no-results'
}>()

const emit = defineEmits<{ clear: [] }>()
</script>

<template>
  <section
    :class="[
      MY_CENTER_CARD_CLASS,
      'flex flex-col items-center justify-center gap-2.5 p-12 text-center',
      variant === 'empty' ? 'min-h-[420px]' : 'min-h-[280px]',
    ]"
    :data-testid="`my-center-${variant}`"
  >
    <template v-if="variant === 'empty'">
      <div
        class="flex size-14 items-center justify-center rounded-(--eod-radius-sm) bg-eod-status-approved"
        aria-hidden="true"
      >
        <FileTextIcon class="size-5 text-eod-primary-text" />
      </div>
      <h2 class="text-base leading-5 font-semibold text-eod-foreground">Wszystko pod kontrolą</h2>
      <p class="max-w-[420px] text-[13px] leading-4 text-eod-muted-foreground">
        Nic nie wymaga teraz Twojej uwagi. Gdy pojawi się dokument do akceptacji, dekretacji lub
        wzmianka, zobaczysz go tutaj.
      </p>
      <Button
        as-child
        variant="outline"
        :class="[EOD_OUTLINE_BUTTON_CLASS, MY_CENTER_BUTTON_SIZE_CLASS]"
      >
        <RouterLink :to="{ name: 'documents' }">Przejdź do dokumentów</RouterLink>
      </Button>
    </template>

    <template v-else>
      <div
        class="flex size-14 items-center justify-center rounded-(--eod-radius-sm) bg-eod-neutral"
        aria-hidden="true"
      >
        <SearchXIcon class="size-[26px] text-eod-muted-foreground" />
      </div>
      <h2 class="text-base leading-5 font-semibold text-eod-foreground">
        Brak spraw spełniających kryteria
      </h2>
      <p class="max-w-[420px] text-[13px] leading-4 text-eod-muted-foreground">
        Zmień filtr lub frazę wyszukiwania albo wyczyść je, aby zobaczyć wszystkie sprawy.
      </p>
      <Button
        variant="outline"
        :class="[EOD_OUTLINE_BUTTON_CLASS, MY_CENTER_BUTTON_SIZE_CLASS]"
        @click="emit('clear')"
      >
        <XIcon class="size-3.5 text-eod-primary-text" aria-hidden="true" />
        Wyczyść filtry
      </Button>
    </template>
  </section>
</template>
