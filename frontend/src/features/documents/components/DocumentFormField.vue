<script setup lang="ts">
import { useId } from 'vue'

import { Label } from '@/components/ui/label'

import { EOD_FILTER_ERROR_CLASS } from '../styles'

defineProps<{
  label: string
  required?: boolean
  /** Dopisek po etykiecie, np. „auto” (pole wyliczane) albo „dokumenty kosztowe”. */
  hint?: string
  error?: string
}>()

const id = useId()
const errorId = useId()
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1.5">
    <Label :for="id" class="gap-1 text-xs leading-4 font-medium text-eod-foreground">
      {{ label }}
      <span v-if="required" class="text-destructive" aria-hidden="true">*</span>
      <span v-if="hint" class="text-[11px] leading-[13px] font-normal text-eod-muted-foreground">
        · {{ hint }}
      </span>
    </Label>
    <!-- Kontrolka dostaje id etykiety oraz stan błędu (aria-invalid/aria-describedby). -->
    <slot
      :id="id"
      :invalid="error ? 'true' : undefined"
      :describedby="error ? errorId : undefined"
    />
    <p v-if="error" :id="errorId" :class="EOD_FILTER_ERROR_CLASS">{{ error }}</p>
  </div>
</template>
