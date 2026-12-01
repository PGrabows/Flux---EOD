<script setup lang="ts">
import { computed } from 'vue'

import { Toaster } from '@/components/ui/sonner'
import { useTheme } from '@/composables/useTheme'

// useTheme to singleton współdzielony z ThemeToggle. Wywołanie w korzeniu utrzymuje go aktywnym
// na każdej trasie (także na ekranie logowania, gdzie nie ma przełącznika): synchronizuje klasę
// `.dark` z wyborem użytkownika i zmianą motywu systemowego.
// `state` to motyw rozstrzygnięty (light/dark) – toasty rich-colors muszą go znać.
const { state } = useTheme()
const resolvedTheme = computed(() => (state.value === 'dark' ? 'dark' : 'light'))
</script>

<template>
  <RouterView />
  <Toaster rich-colors close-button :theme="resolvedTheme" />
</template>
