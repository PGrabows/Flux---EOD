<script setup lang="ts">
import { useForm } from 'vee-validate'
import { computed, useId, watch } from 'vue'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toTypedSchema } from '@/lib/zod-typed-schema'
import { EOD_OUTLINE_BUTTON_CLASS } from '@/shared/styles/eod'

import { REJECT_REASON_MAX_LENGTH, rejectReasonSchema } from '../schemas'

const props = defineProps<{
  documentNumber: string
  /** Trwa odrzucanie – blokuje formularz i zamknięcie dialogu. */
  pending: boolean
}>()

const open = defineModel<boolean>('open', { required: true })

/** Dialog zamyka rodzic po udanym odrzuceniu; przy błędzie zostaje otwarty z treścią. */
const emit = defineEmits<{
  confirm: [reason: string]
  /** Zamknięcie dialogu (Reka: closeAutoFocus) – rodzic może przenieść fokus i wywołać preventDefault. */
  closeAutoFocus: [event: Event]
}>()

const reasonId = useId()
const errorId = useId()

const schema = z.object({ reason: rejectReasonSchema })

const { defineField, errors, handleSubmit, resetForm, submitCount } = useForm({
  validationSchema: toTypedSchema(schema),
  initialValues: { reason: '' },
})

const [reason, reasonAttrs] = defineField('reason')

const reasonError = computed(() => (submitCount.value > 0 ? errors.value.reason : undefined))

// Każde otwarcie zaczyna od pustego formularza.
watch(open, (isOpen) => {
  if (isOpen) resetForm()
})

function onOpenChange(value: boolean) {
  if (!value && props.pending) return
  open.value = value
}

const onSubmit = handleSubmit((values) => {
  if (props.pending) return
  emit('confirm', values.reason)
})

const REJECT_BUTTON_CLASS = [
  EOD_OUTLINE_BUTTON_CLASS,
  'text-eod-status-rejected-foreground hover:text-eod-status-rejected-foreground',
]
</script>

<template>
  <Dialog :open="open" @update:open="onOpenChange">
    <DialogContent
      class="gap-5 rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface p-6 text-eod-foreground ring-0 sm:max-w-md"
      :show-close-button="false"
      data-testid="document-reject-dialog"
      @close-auto-focus="emit('closeAutoFocus', $event)"
    >
      <DialogHeader class="gap-1.5">
        <DialogTitle class="text-base leading-5 font-semibold text-eod-foreground">
          Odrzuć dokument
        </DialogTitle>
        <DialogDescription class="text-[13px] leading-4 text-eod-muted-foreground">
          Podaj powód odrzucenia dokumentu {{ documentNumber }}. Zobaczą go uczestnicy obiegu.
        </DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-5" novalidate @submit="onSubmit">
        <div class="flex flex-col gap-1.5">
          <Label :for="reasonId" class="text-xs leading-4 font-semibold text-eod-foreground">
            Powód odrzucenia
          </Label>
          <Textarea
            :id="reasonId"
            v-model="reason"
            v-bind="reasonAttrs"
            :maxlength="REJECT_REASON_MAX_LENGTH"
            rows="4"
            class="min-h-24 rounded-(--eod-radius-sm) border-eod-border bg-eod-input text-[13px] leading-4 text-eod-foreground placeholder:text-eod-muted-foreground md:text-[13px] dark:bg-eod-input"
            :readonly="pending"
            :aria-invalid="reasonError ? 'true' : undefined"
            :aria-describedby="reasonError ? errorId : undefined"
          />
          <p
            v-if="reasonError"
            :id="errorId"
            class="text-xs leading-4 font-medium text-eod-status-rejected-foreground"
            role="alert"
          >
            {{ reasonError }}
          </p>
        </div>

        <DialogFooter class="m-0 flex-row justify-end gap-2 border-0 bg-transparent p-0">
          <Button
            type="button"
            variant="outline"
            :class="EOD_OUTLINE_BUTTON_CLASS"
            :disabled="pending"
            @click="onOpenChange(false)"
          >
            Anuluj
          </Button>
          <Button type="submit" variant="outline" :class="REJECT_BUTTON_CLASS" :disabled="pending">
            Odrzuć dokument
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
