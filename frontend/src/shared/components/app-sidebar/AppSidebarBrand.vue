<script setup lang="ts">
import { computed } from 'vue'

import { SidebarTrigger, useSidebar } from '@/components/ui/sidebar'
import BrandMark from '@/shared/components/BrandMark.vue'
import ThemeToggle from '@/shared/components/ThemeToggle.vue'

const { open, isMobile } = useSidebar()

const triggerLabel = computed(() => {
  if (isMobile.value) return 'Zamknij panel boczny'
  return open.value ? 'Zwiń panel boczny' : 'Rozwiń panel boczny'
})
</script>

<template>
  <div
    class="flex h-13 items-center gap-3 group-data-[collapsible=icon]:h-auto group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-2"
  >
    <BrandMark
      name="FLUXIS EOD"
      class="flex-1 group-data-[collapsible=icon]:w-14 group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:justify-center"
      name-class="group-data-[collapsible=icon]:hidden"
    />
    <!-- Przełącznik motywu – w tym miejscu zgodnie z Figmą. -->
    <ThemeToggle class="size-7 text-sidebar-muted-foreground" />
    <SidebarTrigger
      class="text-sidebar-muted-foreground"
      :aria-label="triggerLabel"
      :aria-expanded="isMobile ? undefined : open"
    />
  </div>
</template>
