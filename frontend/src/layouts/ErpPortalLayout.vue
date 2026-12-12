<script setup lang="ts">
import { computed } from 'vue'

import { useCurrentUser, useLogout } from '@/features/auth'
import { ErpPortalHeader, type ErpPortalUser, useErpNavCounters } from '@/features/erp-portal'
import DemoBanner from '@/shared/components/DemoBanner.vue'

// Portal ERP ma własny układ (bez sidebara EOD). Layout łączy feature auth
// z prezentacyjnym nagłówkiem portalu – jak AppLayout z AppSidebar.
const { user } = useCurrentUser()
const { counters } = useErpNavCounters()
const { logout } = useLogout()

const headerUser = computed<ErpPortalUser>(() => ({
  displayName: user.value.fullName,
  roleLabel: user.value.roleLabel,
  email: user.value.email,
}))
</script>

<template>
  <div class="flex min-h-svh flex-col bg-eod-page">
    <DemoBanner />
    <ErpPortalHeader
      :user="headerUser"
      :permissions="user.permissions"
      :counters="counters"
      @logout="logout"
    />
    <main class="flex flex-1 flex-col">
      <RouterView />
    </main>
  </div>
</template>
