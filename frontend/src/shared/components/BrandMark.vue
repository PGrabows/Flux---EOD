<script setup lang="ts">
import type { HTMLAttributes } from 'vue'

/**
 * Znak marki (kwadrat z literą „F”) i nazwa produktu – wspólne dla sidebara EOD
 * i nagłówka Portalu ERP. Klasy korzenia przechodzą przez `class`, nazwy – przez `nameClass`.
 */
defineProps<{ name: string; nameClass?: HTMLAttributes['class'] }>()
</script>

<template>
  <span class="flex min-w-0 items-center gap-3">
    <span
      class="flex size-9 shrink-0 items-center justify-center rounded-(--eod-radius-sm) bg-eod-primary text-lg font-bold text-eod-primary-foreground"
      aria-hidden="true"
    >
      F
    </span>
    <span class="truncate text-base font-bold" :class="nameClass">{{ name }}</span>
  </span>
</template>
