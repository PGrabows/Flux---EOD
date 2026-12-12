<script setup lang="ts">
import { ERP_FORM_READONLY_CLASS } from '../styles'

/**
 * Pole wyliczane („· auto”, Figma: tło #f8fafc, tekst wyszarzony) – wartość tylko do odczytu
 * jako `<output>` (czytnik ekranu ogłasza zmianę). `id` z `ErpFormField` wiąże etykietę.
 * Brak wartości – myślnik.
 */
withDefaults(defineProps<{ id?: string; value?: string | number | null }>(), {
  id: undefined,
  value: null,
})
</script>

<template>
  <output :id="id" :class="ERP_FORM_READONLY_CLASS" aria-live="polite" data-testid="erp-form-auto">
    {{ value === null || value === '' ? '—' : value }}
  </output>
</template>
