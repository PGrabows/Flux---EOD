<script setup lang="ts">
import { PlusIcon } from '@lucide/vue'
import { computed } from 'vue'

import { Button } from '@/components/ui/button'
import { isDemoMode } from '@/config/demo'
import { useCurrentUser } from '@/features/auth'
import { DocumentsListPanel } from '@/features/documents'
import { EOD_PRIMARY_BUTTON_CLASS } from '@/shared/styles/eod'

/**
 * Tylko UX – rejestrację autoryzuje serwer.
 *
 * TODO: usunąć warunek demo po podłączeniu formularza do API (krok 7 planu
 * `docs/DOCUMENTS_BACKEND_PLAN.md`) – dziś formularz zapisuje tylko w pamięci przeglądarki.
 */
const { user } = useCurrentUser()
const canUpload = computed(
  () => isDemoMode() && user.value.permissions.includes('documents:upload'),
)
</script>

<template>
  <div class="flex flex-1 flex-col gap-6 bg-eod-page px-4 pt-9 pb-8 md:px-10">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex flex-col gap-1.5">
        <h1 class="text-[28px] leading-[34px] font-bold text-eod-foreground">Dokumenty</h1>
        <p class="text-[13px] leading-4 text-eod-muted-foreground">
          Przeglądaj, wyszukuj i zarządzaj dokumentami w obiegu akceptacji.
        </p>
      </div>
      <Button v-if="canUpload" as-child :class="EOD_PRIMARY_BUTTON_CLASS">
        <RouterLink :to="{ name: 'document-new' }">
          <PlusIcon class="size-3.5" :stroke-width="1.75" aria-hidden="true" />
          Dodaj dokument
        </RouterLink>
      </Button>
    </div>

    <DocumentsListPanel />
  </div>
</template>
