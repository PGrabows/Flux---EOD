<script setup lang="ts">
import { Button } from '@/components/ui/button'
import { isDemoMode } from '@/config/demo'
import { DocumentCreateForm } from '@/features/documents'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

/**
 * TODO: usunąć po podłączeniu formularza do API (krok 7 planu
 * `docs/DOCUMENTS_BACKEND_PLAN.md`) – dziś zapisuje tylko w pamięci przeglądarki, więc poza
 * demo użytkownik straciłby wpisane dane.
 */
const isAvailable = isDemoMode()
</script>

<template>
  <div class="flex flex-1 flex-col bg-eod-page px-4 pt-7 pb-8 md:px-10">
    <DocumentCreateForm v-if="isAvailable" />
    <section
      v-else
      class="flex flex-col items-center gap-3 rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface px-6 py-12 text-center"
      data-testid="document-create-unavailable"
    >
      <h1 class="text-base leading-5 font-semibold text-eod-foreground">
        Dodawanie dokumentów nie jest jeszcze dostępne
      </h1>
      <Button as-child variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS">
        <RouterLink :to="{ name: 'documents' }">Wróć do listy dokumentów</RouterLink>
      </Button>
    </section>
  </div>
</template>
