<script setup lang="ts">
import { SearchIcon } from '@lucide/vue'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import { MY_CENTER_BUTTON_SIZE_CLASS } from '../styles'

defineProps<{
  /** Wyszukiwarka tylko przy liście spraw (w stanie pustym jej nie ma – Figma). */
  showSearch: boolean
}>()

const query = defineModel<string>('query', { required: true })
</script>

<template>
  <header class="flex flex-wrap items-center justify-between gap-4">
    <div class="flex flex-col gap-1.5">
      <h1 class="text-[28px] leading-[34px] font-bold text-eod-foreground">Moje centrum</h1>
      <p class="text-[13px] leading-4 text-eod-muted-foreground">
        Dokumenty i sprawy, które wymagają Twojej uwagi.
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-3">
      <div v-if="showSearch" class="relative w-70 max-w-full">
        <SearchIcon
          class="pointer-events-none absolute top-1/2 left-[13px] size-3.5 -translate-y-1/2 text-eod-muted-foreground"
          aria-hidden="true"
        />
        <Input
          v-model="query"
          type="search"
          aria-label="Szukaj w sprawach"
          placeholder="Szukaj w sprawach…"
          autocomplete="off"
          class="h-10 rounded-(--eod-radius-sm) border-eod-border bg-eod-input pr-[13px] pl-[36px] text-xs text-eod-foreground placeholder:text-eod-muted-foreground md:text-xs"
          data-testid="my-center-search"
        />
      </div>

      <!-- TODO: dedykowana sekcja powiadomień w Ustawieniach, gdy powstanie (`notifications:manage`). -->
      <Button
        as-child
        variant="outline"
        :class="[EOD_OUTLINE_BUTTON_CLASS, MY_CENTER_BUTTON_SIZE_CLASS]"
      >
        <RouterLink :to="{ name: 'settings' }">Ustawienia powiadomień</RouterLink>
      </Button>
    </div>
  </header>
</template>
