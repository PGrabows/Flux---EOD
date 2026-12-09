<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import { Button } from '@/components/ui/button'
import { navFeatureFlags } from '@/config/features'
import { canAccessTarget, type RouteAccessContext } from '@/router/routeAccess'
import BrandMark from '@/shared/components/BrandMark.vue'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import { erpNavTabs, erpUserMenuLinks } from '../navigation'
import type { ErpNavCounters, ErpNavItem, ErpPortalUser } from '../types'
import ErpNavTab from './ErpNavTab.vue'
import ErpUserMenu from './ErpUserMenu.vue'

const props = withDefaults(
  defineProps<{
    user: ErpPortalUser
    /** Uprawnienia użytkownika – tylko do ukrywania pozycji (UX). */
    permissions: readonly string[]
    counters?: ErpNavCounters
  }>(),
  { counters: () => ({}) },
)

const emit = defineEmits<{ logout: [] }>()

const router = useRouter()

// Widoczność wg wymagań trasy docelowej (jedno źródło: meta tras + guard UX).
const accessContext = computed<RouteAccessContext>(() => ({
  flags: navFeatureFlags,
  permissions: props.permissions,
}))
const visible = (items: readonly ErpNavItem[]) =>
  items.filter((item) => canAccessTarget(router, item.to, accessContext.value))

const tabs = computed(() => visible(erpNavTabs))
const menuLinks = computed(() => visible(erpUserMenuLinks))
</script>

<template>
  <header
    class="flex w-full flex-col border-b border-eod-border bg-eod-surface text-eod-foreground"
  >
    <div class="flex items-center gap-4 px-4 py-3.5 md:px-8 xl:px-[120px]">
      <RouterLink
        :to="{ name: 'erp-portal' }"
        class="flex min-w-0 rounded-(--eod-radius-sm) outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <BrandMark name="FLUXIS ERP" />
      </RouterLink>

      <div class="flex-1" />

      <Button
        as-child
        variant="outline"
        :class="[EOD_OUTLINE_BUTTON_CLASS, 'h-10 shrink-0 gap-1.5 px-3.5 py-0']"
      >
        <RouterLink :to="{ name: 'dashboard' }">
          <ArrowLeft class="size-3.5" aria-hidden="true" />
          Fluxis EOD
        </RouterLink>
      </Button>

      <ErpUserMenu :user="user" :links="menuLinks" @logout="emit('logout')" />
    </div>

    <nav
      aria-label="Portal ERP"
      class="flex items-end gap-1 overflow-x-auto pr-4 [scrollbar-width:none] md:pr-8 md:pl-4 xl:pr-[120px] xl:pl-[104px] [&::-webkit-scrollbar]:hidden"
    >
      <ErpNavTab
        v-for="tab in tabs"
        :key="tab.id"
        :item="tab"
        :count="tab.counterKey ? counters[tab.counterKey] : undefined"
      />
    </nav>
  </header>
</template>
