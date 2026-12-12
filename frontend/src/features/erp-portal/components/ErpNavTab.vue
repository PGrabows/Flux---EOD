<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

import type { ErpNavItem } from '../types'

const props = defineProps<{
  item: ErpNavItem
  count?: number
}>()

const route = useRoute()

/**
 * Aktywność z dopasowanej trasy (`meta.erpTab`), nie z porównania ścieżek – odporna na
 * wielkość liter w adresie i obejmuje podstrony modułów. Na trasach bez zakładki
 * (Ustawienia, Pomoc) żadna zakładka nie jest aktywna – stan „None” z Figmy.
 */
const isActive = computed(() => route.meta.erpTab === props.item.to.name)

const hasCount = computed(() => props.count !== undefined && props.count > 0)
/** Badge mieści maks. dwie cyfry – większe wartości jako „99+” (pełna liczba dla czytników). */
const displayCount = computed(() =>
  props.count !== undefined && props.count > 99 ? '99+' : String(props.count),
)
const srCount = computed(() => `, ${props.item.counterLabel ?? 'liczba'}: ${props.count}`)
</script>

<template>
  <RouterLink
    :to="item.to"
    :aria-current="isActive ? 'page' : undefined"
    :data-state="isActive ? 'active' : 'inactive'"
    :data-testid="`erp-tab-${item.id}`"
    class="flex h-12 shrink-0 items-center gap-2 border-b-2 px-4 text-sm leading-4 whitespace-nowrap outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
    :class="
      isActive
        ? 'border-eod-primary-text font-semibold text-eod-primary-text'
        : 'border-transparent font-medium text-eod-muted-foreground hover:text-eod-foreground'
    "
  >
    {{ item.label }}
    <template v-if="hasCount">
      <span
        data-testid="erp-tab-badge"
        class="flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-[7px] text-[11px] leading-[13px] font-semibold tabular-nums"
        :class="
          isActive
            ? 'bg-eod-tab-count-active text-eod-primary-text'
            : 'bg-eod-border text-eod-muted-foreground'
        "
        aria-hidden="true"
      >
        {{ displayCount }}
      </span>
      <span class="sr-only">{{ srCount }}</span>
    </template>
  </RouterLink>
</template>
