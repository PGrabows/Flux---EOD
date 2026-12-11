<script setup lang="ts">
import { isDemoMode } from '@/config/demo'

const visible = isDemoMode()
</script>

<template>
  <div
    v-if="visible"
    role="status"
    class="w-full bg-eod-status-in-approval px-4 py-1.5 text-center text-xs font-medium text-eod-status-in-approval-foreground"
  >
    Wersja demonstracyjna – bez backendu. Zaloguj się dowolnym loginem i hasłem; dane są
    przykładowe.
  </div>
</template>
