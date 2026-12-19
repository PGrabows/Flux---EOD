<script setup lang="ts">
import { CircleAlertIcon } from '@lucide/vue'
import { computed, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  ProcessDetails,
  ProcessList,
  resolveSelectedProcessId,
  useProcessesQuery,
} from '@/features/processes'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

const route = useRoute()
const router = useRouter()

const { data, isPending, isError, refetch } = useProcessesQuery()

const processes = computed(() => data.value?.processes ?? [])

/**
 * Wybrany proces w `?process=` (link do procesu można udostępnić); domyślnie pierwszy
 * z listy. Pozycje listy to linki podmieniające wpis historii z zachowaniem pozostałych
 * parametrów zapytania.
 */
const selectedId = computed(() =>
  resolveSelectedProcessId(
    processes.value.map((process) => process.id),
    route.query.process,
  ),
)

const selected = computed(() => processes.value.find((process) => process.id === selectedId.value))

// Nieznany/niepoprawny `?process=` (też powtórzony – tablica) zastępujemy rozpoznanym
// domyślnym, by udostępniany adres wskazywał wyświetlany proces. Brak parametru zostaje.
watchEffect(() => {
  const requested = route.query.process
  const id = selectedId.value
  if (id === undefined || requested === undefined || requested === id) return
  void router.replace({ query: { ...route.query, process: id } })
})
</script>

<template>
  <div class="@container flex flex-1 flex-col gap-6 bg-eod-page px-4 pt-9 pb-8 md:px-10">
    <div class="flex flex-col gap-1.5">
      <h1 class="text-[28px] leading-[34px] font-bold text-eod-foreground">Procesy</h1>
      <p class="text-[13px] leading-4 text-eod-muted-foreground">
        Procesy akceptacji dokumentów i warunki, jakie dokumenty muszą spełniać. Widoczne dla
        wszystkich użytkowników.
      </p>
    </div>

    <section
      v-if="isPending"
      aria-busy="true"
      aria-label="Wczytywanie procesów"
      class="flex flex-col gap-6 @4xl:flex-row @4xl:items-start"
      data-testid="processes-loading"
    >
      <Skeleton class="h-[320px] rounded-(--eod-radius-lg) bg-eod-neutral @4xl:w-[300px]" />
      <div class="flex flex-1 flex-col gap-6">
        <Skeleton class="h-[120px] rounded-(--eod-radius-lg) bg-eod-neutral" />
        <Skeleton class="h-[420px] rounded-(--eod-radius-lg) bg-eod-neutral" />
      </div>
    </section>

    <!-- Błąd odświeżenia przy istniejących danych nie chowa procesów. -->
    <section
      v-else-if="isError && !data"
      role="alert"
      class="flex flex-col items-center gap-3 rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface px-6 py-12 text-center"
    >
      <CircleAlertIcon class="size-6 text-eod-status-rejected-foreground" aria-hidden="true" />
      <p class="text-sm font-semibold text-eod-foreground">Nie udało się wczytać procesów.</p>
      <Button variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS" @click="refetch()">
        Spróbuj ponownie
      </Button>
    </section>

    <template v-else-if="data">
      <p
        v-if="!selected"
        class="rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface px-6 py-12 text-center text-sm text-eod-muted-foreground"
        data-testid="processes-empty"
      >
        Nie zdefiniowano jeszcze żadnych procesów.
      </p>

      <div v-else class="flex flex-col gap-6 @4xl:flex-row @4xl:items-start">
        <ProcessList
          class="@4xl:w-[300px] @4xl:shrink-0"
          :processes="processes"
          :selected-id="selectedId"
        />
        <ProcessDetails :process="selected" />
      </div>
    </template>
  </div>
</template>
