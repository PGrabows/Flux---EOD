<script setup lang="ts">
import { ERP_EMPTY_TEXT_CLASS } from '../../styles'

/** Komunikat pustej listy w karcie sekcji, np. „Brak wniosków”. */
defineProps<{ text: string }>()
</script>

<template>
  <p :class="ERP_EMPTY_TEXT_CLASS" data-testid="erp-empty">{{ text }}</p>
</template>
