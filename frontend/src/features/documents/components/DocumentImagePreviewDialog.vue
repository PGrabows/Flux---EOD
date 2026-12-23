<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import type { DocumentAttachment } from '../types'

const props = defineProps<{
  /** Podglądany obraz; `null` – dialog zamknięty. */
  attachment: DocumentAttachment | null
  previewUrl: (attachment: DocumentAttachment) => string
}>()

const emit = defineEmits<{ close: [] }>()

const url = computed(() => (props.attachment ? props.previewUrl(props.attachment) : undefined))

const failed = ref(false)
watch(url, () => {
  failed.value = false
})
</script>

<template>
  <Dialog :open="attachment !== null" @update:open="(open: boolean) => !open && emit('close')">
    <DialogContent
      v-if="attachment"
      class="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-4 rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface p-5 text-eod-foreground ring-0 sm:max-w-4xl"
      :show-close-button="false"
      data-testid="document-image-preview"
    >
      <DialogHeader class="min-w-0 gap-1">
        <DialogTitle class="text-sm leading-5 font-semibold break-words text-eod-foreground">
          {{ attachment.fileName }}
        </DialogTitle>
        <DialogDescription class="sr-only">Podgląd załącznika</DialogDescription>
      </DialogHeader>
      <p v-if="failed" role="alert" class="py-10 text-center text-[13px] text-eod-muted-foreground">
        Nie udało się wczytać podglądu.
      </p>
      <img
        v-else
        :src="url"
        :alt="`Podgląd pliku ${attachment.fileName}`"
        class="mx-auto max-h-full min-h-0 max-w-full object-contain"
        @error="failed = true"
      />
      <DialogFooter class="m-0 flex-row justify-end gap-2 border-0 bg-transparent p-0">
        <DialogClose as-child>
          <Button variant="outline" :class="EOD_OUTLINE_BUTTON_CLASS">Zamknij</Button>
        </DialogClose>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
