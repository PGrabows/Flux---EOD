<script setup lang="ts">
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

import { DOCUMENT_TAB_LABELS } from '../constants'
import type { DocumentTab } from '../types'

const props = defineProps<{
  /** Dostępne zakładki w kolejności na pasku. */
  tabs: readonly DocumentTab[]
  /** Liczniki przy zakładkach (np. załączniki); brak – zakładka bez licznika. */
  counts: Partial<Record<DocumentTab, number | undefined>>
}>()

const tab = defineModel<DocumentTab>({ required: true })

defineSlots<Record<DocumentTab, () => unknown>>()

function onUpdate(value: string | number) {
  const next = props.tabs.find((item) => item === value)
  if (next) tab.value = next
}

/*
 * Zakładki w stylu karty przeglądarki (Figma): pasek nachodzi 1 px na górną krawędź panelu,
 * aktywna karta ma tło panelu i jasną dolną krawędź, więc łączy się z panelem.
 * Klasy nadpisują domyślny wygląd prymitywu shadcn-vue (bez modyfikacji `components/ui`).
 */
const LIST_CLASS =
  'relative z-[2] -mb-px h-auto w-full items-end justify-start gap-1 overflow-x-auto rounded-none bg-transparent p-0 group-data-horizontal/tabs:h-auto'

const TRIGGER_CLASS =
  'h-[42px] flex-none gap-2 rounded-none rounded-t-(--eod-radius-sm) border border-eod-border bg-eod-tab-inactive px-4 py-0 text-[13px] leading-4 font-medium text-eod-muted-foreground hover:text-eod-foreground focus-visible:ring-inset dark:text-eod-muted-foreground dark:hover:text-eod-foreground data-active:border-b-eod-surface data-active:bg-eod-surface data-active:font-semibold data-active:text-eod-primary-text group-data-[variant=default]/tabs-list:data-active:shadow-none dark:data-active:border-eod-border dark:data-active:border-b-eod-surface dark:data-active:bg-eod-surface dark:data-active:text-eod-primary-text'

const PANEL_CLASS =
  'relative z-[1] rounded-(--eod-radius-lg) rounded-tl-none border border-eod-border bg-eod-surface p-6 text-eod-foreground focus-visible:ring-3 focus-visible:ring-ring/50'
</script>

<template>
  <Tabs :model-value="tab" class="isolate gap-0" @update:model-value="onUpdate">
    <TabsList :class="LIST_CLASS" aria-label="Sekcje dokumentu">
      <TabsTrigger
        v-for="item in tabs"
        :key="item"
        :value="item"
        :class="TRIGGER_CLASS"
        :data-testid="`document-tab-${item}`"
      >
        {{ DOCUMENT_TAB_LABELS[item] }}
        <template v-if="counts[item] !== undefined">
          <span
            :class="[
              'flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-[7px] text-[11px] leading-[13px] font-semibold',
              item === tab
                ? 'bg-eod-tab-count-active text-eod-primary-text'
                : 'bg-eod-border text-eod-muted-foreground',
            ]"
            aria-hidden="true"
          >
            {{ counts[item] }}
          </span>
          <span class="sr-only">({{ counts[item] }})</span>
        </template>
      </TabsTrigger>
    </TabsList>

    <TabsContent
      v-for="item in tabs"
      :key="item"
      :value="item"
      :class="PANEL_CLASS"
      :data-testid="`document-panel-${item}`"
    >
      <slot :name="item" />
    </TabsContent>
  </Tabs>
</template>
