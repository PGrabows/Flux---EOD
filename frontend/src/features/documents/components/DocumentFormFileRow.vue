<script setup lang="ts">
import iconFileUrl from '../assets/icon-file.svg'
import DocumentMaskIcon from './DocumentMaskIcon.vue'

defineProps<{
  fileName: string
  meta: string
  /** Plik do usunięcia – przekreślona nazwa. */
  struck?: boolean
}>()
</script>

<template>
  <li
    class="flex flex-wrap items-center gap-3 rounded-(--eod-radius-md) border border-eod-border bg-eod-surface px-3 py-2.5"
  >
    <span
      class="flex size-9 shrink-0 items-center justify-center rounded-(--eod-radius-sm) bg-eod-primary-soft"
      aria-hidden="true"
    >
      <DocumentMaskIcon
        :src="iconFileUrl"
        :width="12.5"
        :height="15.5"
        class="bg-eod-primary-text"
      />
    </span>
    <div class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span
        :class="[
          'truncate text-[13px] leading-4 font-semibold text-eod-foreground',
          struck && 'line-through opacity-60',
        ]"
        :title="fileName"
      >
        {{ fileName }}
      </span>
      <span class="text-[11px] leading-[13px] text-eod-muted-foreground">{{ meta }}</span>
      <slot name="details" />
    </div>
    <slot />
  </li>
</template>
