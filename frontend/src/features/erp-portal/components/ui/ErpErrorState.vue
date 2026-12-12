<script setup lang="ts">
import { CircleAlertIcon } from '@lucide/vue'

import { Button } from '@/components/ui/button'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

/** Błąd wczytania danych widoku (wzorzec „Moje centrum”) z przyciskiem ponowienia. */
withDefaults(defineProps<{ message?: string }>(), {
  message: 'Nie udało się wczytać danych.',
})

const emit = defineEmits<{ retry: [] }>()
</script>

<template>
  <section
    role="alert"
    class="flex flex-col items-center gap-3 rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface px-6 py-12 text-center"
    data-testid="erp-error"
  >
    <CircleAlertIcon class="size-6 text-eod-status-rejected-foreground" aria-hidden="true" />
    <p class="text-sm font-semibold text-eod-foreground">{{ message }}</p>
    <Button variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS" @click="emit('retry')">
      Spróbuj ponownie
    </Button>
  </section>
</template>
