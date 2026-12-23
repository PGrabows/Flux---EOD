<script setup lang="ts">
import { ClockAlertIcon } from '@lucide/vue'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { getSafeRedirect, LoginForm, SESSION_EXPIRED_REASON } from '@/features/auth'
import DemoBanner from '@/shared/components/DemoBanner.vue'

const route = useRoute()
const router = useRouter()

const sessionExpired = computed(() => route.query.reason === SESSION_EXPIRED_REASON)

function onSuccess() {
  // Tylko ścieżki wewnętrzne – bez otwartego przekierowania na obce domeny.
  router.replace(getSafeRedirect(route.query.redirect))
}
</script>

<template>
  <DemoBanner />
  <div class="flex min-h-screen flex-col items-center justify-center gap-6 bg-eod-page px-4 py-10">
    <div class="flex items-center gap-2.5">
      <span
        class="flex size-10 items-center justify-center rounded-[10px] bg-primary text-xl font-bold text-primary-foreground"
        aria-hidden="true"
      >
        F
      </span>
      <span class="text-lg font-bold">FLUXIS EOD</span>
    </div>

    <main class="flex w-full max-w-[420px] flex-col gap-4">
      <p
        v-if="sessionExpired"
        role="status"
        data-testid="session-expired"
        class="flex items-center gap-2 rounded-[10px] border bg-card px-4 py-3 text-[13px] font-medium text-card-foreground"
      >
        <ClockAlertIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        Sesja wygasła. Zaloguj się ponownie, aby kontynuować.
      </p>
      <LoginForm @success="onSuccess" />
    </main>

    <footer class="text-[11px] text-muted-foreground">
      © 2026 Fluxis · System obiegu dokumentów EOD
    </footer>
  </div>
</template>
