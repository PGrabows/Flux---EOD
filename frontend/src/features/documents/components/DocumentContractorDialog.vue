<script setup lang="ts">
import { useQueryClient } from '@tanstack/vue-query'
import { useForm } from 'vee-validate'
import { computed, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { z } from 'zod'

import { getApiErrorCode, getApiErrorFields } from '@/api/errors'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { toTypedSchema } from '@/lib/zod-typed-schema'
import { EOD_OUTLINE_BUTTON_CLASS, EOD_PRIMARY_BUTTON_CLASS } from '@/shared/styles/eod'

import { createContractor, documentFormDictionariesQueryKey } from '../api/documentCreate'
import { CONTRACTOR_NAME_MAX_LENGTH } from '../schemas'
import { DOCUMENT_FORM_INPUT_CLASS } from '../styles'
import { type ContractorEntry, isValidNip, normalizeNip } from '../utils/contractors'
import DocumentFormField from './DocumentFormField.vue'

const props = defineProps<{ open: boolean; suggestedName: string }>()
const emit = defineEmits<{ close: []; created: [entry: ContractorEntry] }>()

const queryClient = useQueryClient()

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: 'Podaj nazwę firmy' })
    .max(CONTRACTOR_NAME_MAX_LENGTH, {
      error: `Nazwa może mieć maksymalnie ${CONTRACTOR_NAME_MAX_LENGTH} znaków`,
    }),
  nip: z
    .string()
    .trim()
    .refine((value) => value === '' || isValidNip(normalizeNip(value)), {
      error: 'Niepoprawny NIP – sprawdź cyfry',
    }),
})

const { defineField, errors, handleSubmit, resetForm, setFieldError, submitCount } = useForm({
  validationSchema: toTypedSchema(schema),
  initialValues: { name: '', nip: '' },
})
const [name, nameAttrs] = defineField('name')
const [nip, nipAttrs] = defineField('nip')
const shownErrors = computed(() => (submitCount.value > 0 ? errors.value : {}))

const isPending = ref(false)

// Każde otwarcie zaczyna od nazwy wpisanej w polu formularza.
watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    const typed = props.suggestedName.trim()
    const isNip = isValidNip(normalizeNip(typed))
    resetForm({ values: { name: isNip ? '' : typed, nip: isNip ? typed : '' } })
  },
)

function onOpenChange(value: boolean) {
  if (!value && !isPending.value) emit('close')
}

const submit = handleSubmit(async (values) => {
  if (isPending.value) return
  isPending.value = true
  try {
    const nipDigits = normalizeNip(values.nip)
    emit('created', await createContractor({ name: values.name, nip: nipDigits || null }))
    toast.success(`Dodano firmę: ${values.name}`)
  } catch (error) {
    if (getApiErrorCode(error) === 'already_exists') {
      setFieldError(
        values.nip ? 'nip' : 'name',
        values.nip
          ? 'Firma z tym NIP jest już w słowniku – wpisz NIP w formularzu, żeby ją wybrać'
          : 'Firma o tej nazwie jest już w słowniku',
      )
      // Mogła ją dodać inna osoba już po otwarciu formularza.
      void queryClient.invalidateQueries({ queryKey: documentFormDictionariesQueryKey })
    } else if (getApiErrorFields(error).includes('nip')) {
      setFieldError('nip', 'Niepoprawny NIP – sprawdź cyfry')
    } else toast.error('Nie udało się dodać firmy. Spróbuj ponownie.')
  } finally {
    isPending.value = false
  }
})

/** Dialog jest w drzewie Vue wewnątrz formularza dokumentu – nie wysyłamy go przy okazji. */
function onSubmit(event: Event) {
  event.stopPropagation()
  void submit(event)
}
</script>

<template>
  <Dialog :open="open" @update:open="onOpenChange">
    <DialogContent
      class="gap-5 rounded-(--eod-radius-lg) border border-eod-border bg-eod-surface p-6 text-eod-foreground ring-0 sm:max-w-md"
      :show-close-button="false"
      data-testid="contractor-dialog"
    >
      <DialogHeader class="gap-1.5">
        <DialogTitle class="text-base leading-5 font-semibold text-eod-foreground">
          Nowa firma w słowniku
        </DialogTitle>
        <DialogDescription class="text-[13px] leading-4 text-eod-muted-foreground">
          Będzie dostępna dla wszystkich osób dodających dokumenty.
        </DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-4" novalidate @submit="onSubmit">
        <DocumentFormField
          v-slot="{ id, invalid, describedby }"
          label="Nazwa"
          required
          :error="shownErrors.name"
        >
          <Input
            :id="id"
            v-model="name"
            v-bind="nameAttrs"
            name="contractorName"
            autocomplete="off"
            :maxlength="CONTRACTOR_NAME_MAX_LENGTH"
            required
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            :class="DOCUMENT_FORM_INPUT_CLASS"
          />
        </DocumentFormField>
        <DocumentFormField
          v-slot="{ id, invalid, describedby }"
          label="NIP"
          hint="puste, jeśli firma nie ma polskiego NIP"
          :error="shownErrors.nip"
        >
          <Input
            :id="id"
            v-model="nip"
            v-bind="nipAttrs"
            name="contractorNip"
            autocomplete="off"
            maxlength="30"
            :aria-invalid="invalid"
            :aria-describedby="describedby"
            :class="DOCUMENT_FORM_INPUT_CLASS"
          />
        </DocumentFormField>

        <DialogFooter class="m-0 flex-row justify-end gap-2 border-0 bg-transparent p-0">
          <Button
            type="button"
            variant="outline"
            :class="EOD_OUTLINE_BUTTON_CLASS"
            :disabled="isPending"
            @click="emit('close')"
          >
            Anuluj
          </Button>
          <Button type="submit" :class="EOD_PRIMARY_BUTTON_CLASS" :disabled="isPending">
            Dodaj firmę
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
