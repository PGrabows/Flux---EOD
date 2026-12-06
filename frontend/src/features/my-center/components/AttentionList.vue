<script setup lang="ts">
import { computed } from 'vue'

import { OTHER_SECTION_TITLE, URGENT_SECTION_TITLE } from '../constants'
import type { AttentionRow } from '../types'
import type { AttentionSections } from '../utils/attention'
import AttentionSection from './AttentionSection.vue'
import MyCenterEmptyState from './MyCenterEmptyState.vue'

const props = defineProps<{ sections: AttentionSections<AttentionRow> }>()

const emit = defineEmits<{ open: [row: AttentionRow]; clear: [] }>()

const total = computed(() => props.sections.urgent.length + props.sections.other.length)
</script>

<template>
  <div class="flex flex-col gap-[22px]" data-testid="attention-list">
    <p class="sr-only" aria-live="polite">Liczba spraw na liście: {{ total }}</p>

    <MyCenterEmptyState v-if="total === 0" variant="no-results" @clear="emit('clear')" />

    <template v-else>
      <AttentionSection
        v-if="sections.urgent.length > 0"
        :title="URGENT_SECTION_TITLE"
        :rows="sections.urgent"
        data-testid="attention-section-urgent"
        @open="(row) => emit('open', row)"
      />
      <AttentionSection
        v-if="sections.other.length > 0"
        :title="OTHER_SECTION_TITLE"
        :rows="sections.other"
        data-testid="attention-section-other"
        @open="(row) => emit('open', row)"
      />
    </template>
  </div>
</template>
