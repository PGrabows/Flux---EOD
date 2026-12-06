<script setup lang="ts">
import { useForm } from 'vee-validate'
import { computed, useId } from 'vue'
import { z } from 'zod'

import { Label } from '@/components/ui/label'
import { toTypedSchema } from '@/lib/zod-typed-schema'
import { getInitials } from '@/lib/utils'

import iconSendUrl from '../assets/icon-send.svg'
import { COMMENT_MAX_LENGTH, commentBodySchema } from '../schemas'
import { DOCUMENT_EMPTY_CLASS } from '../styles'
import type { DocumentComment } from '../types'
import { formatDateTimeShort } from '../utils/format'
import DocumentMaskIcon from './DocumentMaskIcon.vue'

const props = defineProps<{
  comments: readonly DocumentComment[]
  /**
   * Wysyła komentarz; odrzucona obietnica = błąd (treść zostaje w polu, komunikat pokazuje
   * wywołujący). Po sukcesie pole jest czyszczone.
   */
  submitComment: (body: string) => Promise<void>
  /** Inna akcja na dokumencie w toku – blokuje wysyłanie. */
  disabled?: boolean
}>()

const inputId = useId()
const errorId = useId()

const schema = z.object({ body: commentBodySchema })

const { defineField, errors, handleSubmit, resetForm, isSubmitting, submitCount } = useForm({
  validationSchema: toTypedSchema(schema),
  initialValues: { body: '' },
})

const [body, bodyAttrs] = defineField('body')

// Błąd walidacji dopiero po pierwszej próbie wysłania (puste pole przy wejściu to nie błąd).
const bodyError = computed(() => (submitCount.value > 0 ? errors.value.body : undefined))

const onSubmit = handleSubmit(async (values) => {
  try {
    await props.submitComment(values.body)
    resetForm()
  } catch {
    // Treść zostaje w polu – użytkownik może ponowić.
  }
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <ul v-if="comments.length > 0" class="flex flex-col gap-3.5" aria-label="Komentarze">
      <li
        v-for="comment in comments"
        :key="comment.id"
        class="flex items-start gap-2.5"
        data-testid="document-comment"
      >
        <span
          class="flex size-7 shrink-0 items-center justify-center rounded-full bg-eod-primary-soft text-[10px] leading-3 font-bold text-eod-primary-text"
          aria-hidden="true"
        >
          {{ getInitials(comment.author) }}
        </span>
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span class="text-xs leading-[15px] font-semibold text-eod-foreground">
              {{ comment.author }}
            </span>
            <time
              :datetime="comment.createdAt"
              class="text-[11px] leading-[13px] text-eod-muted-foreground"
            >
              {{ formatDateTimeShort(comment.createdAt) }}
            </time>
          </div>
          <p class="text-xs leading-[15px] break-words whitespace-pre-line text-eod-foreground">
            {{ comment.body }}
          </p>
        </div>
      </li>
    </ul>
    <p v-else :class="DOCUMENT_EMPTY_CLASS">Brak komentarzy.</p>

    <form class="flex flex-col gap-1.5" novalidate @submit="onSubmit">
      <Label :for="inputId" class="sr-only">Treść komentarza</Label>
      <div
        class="flex h-10 items-center gap-2 rounded-(--eod-radius-sm) border border-eod-border bg-eod-input pr-1.5 pl-[13px] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50"
        :class="bodyError ? 'border-eod-status-rejected-foreground' : undefined"
      >
        <input
          :id="inputId"
          v-model="body"
          v-bind="bodyAttrs"
          type="text"
          autocomplete="off"
          :maxlength="COMMENT_MAX_LENGTH"
          placeholder="Dodaj komentarz…"
          class="h-full min-w-0 flex-1 bg-transparent text-xs leading-[15px] text-eod-foreground outline-none placeholder:text-eod-muted-foreground"
          :readonly="isSubmitting"
          :aria-invalid="bodyError ? 'true' : undefined"
          :aria-describedby="bodyError ? errorId : undefined"
        />
        <button
          type="submit"
          class="flex size-7 shrink-0 items-center justify-center rounded-(--eod-radius-xs) bg-eod-primary outline-none hover:bg-eod-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
          aria-label="Wyślij komentarz"
          :disabled="isSubmitting || disabled"
        >
          <DocumentMaskIcon
            :src="iconSendUrl"
            :width="12.8334"
            :height="12.8334"
            class="bg-eod-primary-foreground"
          />
        </button>
      </div>
      <p
        v-if="bodyError"
        :id="errorId"
        class="text-xs leading-4 font-medium text-eod-status-rejected-foreground"
        role="alert"
      >
        {{ bodyError }}
      </p>
    </form>
  </div>
</template>
