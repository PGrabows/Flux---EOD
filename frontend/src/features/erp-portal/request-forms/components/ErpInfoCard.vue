<script setup lang="ts">
import ErpSectionCard from '../../components/ui/ErpSectionCard.vue'
import { ERP_FORM_NOTE_CLASS } from '../styles'

/**
 * Panel informacyjny w kolumnie bocznej (Figma: „Dobrze wiedzieć”): akapity 12 px oddzielone
 * poziomą linią.
 */
withDefaults(defineProps<{ title?: string; paragraphs: readonly string[] }>(), {
  title: 'Dobrze wiedzieć',
})
</script>

<template>
  <ErpSectionCard :title="title" data-testid="erp-info-card">
    <template v-for="(paragraph, index) in paragraphs" :key="index">
      <div v-if="index > 0" class="h-px w-full bg-eod-border" aria-hidden="true" />
      <p :class="ERP_FORM_NOTE_CLASS">{{ paragraph }}</p>
    </template>
  </ErpSectionCard>
</template>
