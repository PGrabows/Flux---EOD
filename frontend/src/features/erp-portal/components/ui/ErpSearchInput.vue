<script setup lang="ts">
import { SearchIcon } from '@lucide/vue'
import { useTemplateRef } from 'vue'

import { Input } from '@/components/ui/input'

/**
 * Pole wyszukiwania portalu (Figma: 40 px, tło `eod-input`, lupa 14 px). Atrybuty
 * (np. `data-testid`) trafiają na `<input>`, nie na opakowanie.
 */
defineOptions({ inheritAttrs: false })

withDefaults(
  defineProps<{
    /** Nazwa dostępna pola (bez widocznej etykiety). */
    label: string
    placeholder: string
    /** Szerokość opakowania, np. `w-80`, `w-[360px]` (zawsze z `max-w-full`). */
    widthClass?: string
  }>(),
  { widthClass: 'w-80' },
)

const query = defineModel<string>({ required: true })

const root = useTemplateRef<HTMLDivElement>('root')

defineExpose({
  focus: () => root.value?.querySelector('input')?.focus(),
})
</script>

<template>
  <div ref="root" :class="['relative max-w-full', widthClass]">
    <SearchIcon
      class="pointer-events-none absolute top-1/2 left-[13px] size-3.5 -translate-y-1/2 text-eod-muted-foreground"
      aria-hidden="true"
    />
    <Input
      v-model="query"
      v-bind="$attrs"
      type="search"
      :aria-label="label"
      :placeholder="placeholder"
      autocomplete="off"
      maxlength="100"
      class="h-10 rounded-(--eod-radius-sm) border-eod-border bg-eod-input pr-[13px] pl-9 text-xs text-eod-foreground placeholder:text-eod-muted-foreground md:text-xs dark:bg-eod-input"
    />
  </div>
</template>
