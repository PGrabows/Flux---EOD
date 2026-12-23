<script setup lang="ts">
import { computed } from 'vue'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  DocumentEditForm,
  normalizeDocumentId,
  useDocumentFormDictionariesQuery,
  useEditableDocumentQuery,
} from '@/features/documents'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

const props = defineProps<{ id: string }>()

const id = computed(() => normalizeDocumentId(props.id))
const documentQuery = useEditableDocumentQuery(id)
const dictionariesQuery = useDocumentFormDictionariesQuery()

const document = computed(() => documentQuery.data.value)
const dictionaries = computed(() => dictionariesQuery.data.value)
const isError = computed(
  () =>
    (documentQuery.isError.value && document.value === undefined) ||
    (dictionariesQuery.isError.value && dictionaries.value === undefined),
)

function reload() {
  if (documentQuery.isError.value) void documentQuery.refetch()
  if (dictionariesQuery.isError.value) void dictionariesQuery.refetch()
}

const CARD_CLASS =
  'flex flex-col items-center gap-3 rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface px-6 py-12 text-center'
</script>

<template>
  <div class="flex flex-1 flex-col bg-eod-page px-4 pt-7 pb-8 md:px-10">
    <section v-if="document === null" :class="CARD_CLASS" data-testid="document-not-found">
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

    <section v-else-if="isError" role="alert" :class="CARD_CLASS">
      <h1 class="text-base leading-5 font-semibold text-eod-foreground">
        Nie udało się wczytać formularza
      </h1>
      <Button variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS" @click="reload">
        Spróbuj ponownie
      </Button>
    </section>

    <section
      v-else-if="!document || !dictionaries"
      aria-busy="true"
      aria-label="Wczytywanie formularza"
      class="flex flex-col gap-6"
      data-testid="document-form-loading"
    >
      <h1 class="sr-only">Edytuj dokument</h1>
      <Skeleton class="h-[70px] rounded-(--eod-radius-lg) bg-eod-neutral" />
      <Skeleton class="h-[300px] rounded-(--eod-radius-lg) bg-eod-neutral" />
    </section>

    <section
      v-else-if="!document.allowedActions.includes('edit')"
      :class="CARD_CLASS"
      data-testid="document-not-editable"
    >
      <h1 class="text-base leading-5 font-semibold text-eod-foreground">
        Tego dokumentu nie można edytować
      </h1>
      <p class="text-[13px] leading-4 text-eod-muted-foreground">
        Nie pozwala na to jego status albo Twoje uprawnienia.
      </p>
      <Button as-child variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS">
        <RouterLink :to="{ name: 'document-details', params: { id: document.id } }">
          Wróć do dokumentu
        </RouterLink>
      </Button>
    </section>

    <DocumentEditForm v-else :key="document.id" :document="document" :dictionaries="dictionaries" />
  </div>
</template>
