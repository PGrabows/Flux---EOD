<script setup lang="ts">
import { CircleAlertIcon, SearchXIcon } from '@lucide/vue'
import { computed } from 'vue'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  DocumentDetailsContent,
  normalizeDocumentId,
  useDocumentDetailsQuery,
} from '@/features/documents'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

const props = defineProps<{ id: string }>()

/** Id w postaci kanonicznej – `/documents/DOC-00183` pokazuje doc-00183. */
const id = computed(() => normalizeDocumentId(props.id))

const { data, isPending, isError, refetch } = useDocumentDetailsQuery(id)
</script>

<template>
  <div class="flex flex-1 flex-col gap-6 bg-eod-page px-4 py-8 md:px-10">
    <section
      v-if="isPending"
      aria-busy="true"
      aria-label="Wczytywanie szczegółów dokumentu"
      class="flex flex-col gap-6"
      data-testid="document-details-loading"
    >
      <h1 class="sr-only">Szczegóły dokumentu</h1>
      <Skeleton class="h-4 w-48 rounded-(--eod-radius-xs) bg-eod-neutral" />
      <Skeleton class="h-[70px] w-96 max-w-full rounded-(--eod-radius-md) bg-eod-neutral" />
      <Skeleton class="h-[156px] rounded-(--eod-radius-lg) bg-eod-neutral" />
      <Skeleton class="h-[300px] rounded-(--eod-radius-lg) bg-eod-neutral" />
    </section>

    <!-- Błąd odświeżenia przy istniejących danych nie chowa szczegółów. -->
    <section
      v-else-if="isError && !data"
      role="alert"
      class="flex flex-col items-center gap-3 rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface px-6 py-12 text-center"
    >
      <h1 class="sr-only">Szczegóły dokumentu</h1>
      <CircleAlertIcon class="size-6 text-eod-status-rejected-foreground" aria-hidden="true" />
      <p class="text-sm font-semibold text-eod-foreground">
        Nie udało się wczytać szczegółów dokumentu.
      </p>
      <Button variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS" @click="refetch()">
        Spróbuj ponownie
      </Button>
    </section>

    <section
      v-else-if="!data"
      class="flex flex-col items-center gap-3 rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface px-6 py-12 text-center"
      data-testid="document-not-found"
    >
      <div
        class="flex size-14 items-center justify-center rounded-(--eod-radius-lg) bg-eod-neutral"
        aria-hidden="true"
      >
        <SearchXIcon class="size-[26px] text-eod-muted-foreground" />
      </div>
      <h1 class="text-base leading-5 font-semibold text-eod-foreground">
        Nie znaleziono dokumentu
      </h1>
      <p class="text-[13px] leading-4 text-eod-muted-foreground">
        Dokument nie istnieje albo nie masz do niego dostępu.
      </p>
      <Button as-child variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS">
        <RouterLink :to="{ name: 'documents' }">Wróć do listy dokumentów</RouterLink>
      </Button>
    </section>

    <!-- `key` – po zmianie dokumentu stan lokalny (dialog, szkic komentarza) zaczyna od zera. -->
    <DocumentDetailsContent v-else :key="data.id" :document="data" />
  </div>
</template>
