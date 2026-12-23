import { useQueryClient } from '@tanstack/vue-query'
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'

import { isUnknownOutcome } from '@/api/errors'
import { isDemoMode } from '@/config/demo'

import { createDocument, useDocumentFormDictionariesQuery } from '../api/documentCreate'
import { documentDetailsQueryKey } from '../api/documentDetails'
import { documentsQueryKey } from '../api/documents'
import { createEmptyDocumentForm, DOCUMENT_FORM_STEPS } from '../documentFormSchema'
import { DocumentActionError } from '../errors'
import type { DocumentDetails } from '../types'
import { getRegistrationReadiness } from '../utils/documentCreate'
import { useAttachmentQueue } from './useAttachmentQueue'
import { useDocumentForm } from './useDocumentForm'
import { useSaveGuard } from './useSaveGuard'

/** Indeks „kroku” podsumowania – po czterech krokach kreatora. */
const DOCUMENT_FORM_SUMMARY_STEP = DOCUMENT_FORM_STEPS.length

/**
 * Stan kreatora „Dodaj dokument”: jeden formularz dla wszystkich kroków (wartości zostają przy
 * przechodzeniu między krokami), rejestracja, a po niej wysyłka plików.
 */
export function useDocumentCreateForm({ onInvalid }: { onInvalid?: () => void } = {}) {
  const queryClient = useQueryClient()
  const router = useRouter()
  const dictionariesQuery = useDocumentFormDictionariesQuery()
  const form = useDocumentForm({
    dictionaries: dictionariesQuery.data,
    initialValues: createEmptyDocumentForm(),
  })
  const { values, schema, attachments, validateField, setFieldTouched, handleSubmit } = form

  const readiness = computed(() => {
    const issues = schema.value.safeParse(values).error?.issues ?? []
    return getRegistrationReadiness(
      values,
      new Set(issues.map((issue) => String(issue.path[0]))),
      form.requiredFields.value,
      attachments.value.length,
    )
  })

  /** 0–3: kroki kreatora, 4: podsumowanie. */
  const stepIndex = ref(0)
  const isSummary = computed(() => stepIndex.value === DOCUMENT_FORM_SUMMARY_STEP)

  /** „Dalej”: waliduje tylko pola bieżącego kroku; przy błędach zostaje na kroku. */
  async function goNext() {
    const fields = DOCUMENT_FORM_STEPS[stepIndex.value]?.fields ?? []
    const results = await Promise.all(fields.map((field) => validateField(field)))
    for (const field of fields) setFieldTouched(field, true)
    if (results.some((result) => !result.valid)) {
      onInvalid?.()
      return
    }
    stepIndex.value = Math.min(stepIndex.value + 1, DOCUMENT_FORM_SUMMARY_STEP)
  }

  function goBack() {
    stepIndex.value = Math.max(stepIndex.value - 1, 0)
  }

  const queue = useAttachmentQueue()
  // Ustawiana synchronicznie – drugie kliknięcie nie zarejestruje dokumentu ponownie.
  const isRegistering = ref(false)
  /** Po rejestracji formularza nie da się już zmienić ani wysłać; mogą trwać operacje na plikach. */
  const registered = ref<DocumentDetails | null>(null)
  useSaveGuard(() => isRegistering.value || queue.isRunning.value)

  async function finish(details: DocumentDetails) {
    toast.success(`Zarejestrowano dokument ${details.number}.`)
    await router.push({ name: 'document-details', params: { id: details.id } })
  }

  function onRegisterError(error: unknown) {
    if (error instanceof DocumentActionError) toast.error(error.message)
    else if (isUnknownOutcome(error)) {
      toast.error(
        'Połączenie zostało przerwane i nie wiadomo, czy dokument się zapisał. Sprawdź listę dokumentów, zanim spróbujesz ponownie.',
      )
    } else if (form.showServerErrors(error)) {
      toast.error('Popraw zaznaczone pola.')
      onInvalid?.()
    } else toast.error('Nie udało się zarejestrować dokumentu. Spróbuj ponownie.')
  }

  const submit = handleSubmit(async (formValues) => {
    let details: DocumentDetails
    try {
      details = await createDocument({
        values: formValues,
        contractors: form.contractors.value,
        attachments: attachments.value,
        budget: form.selectedBudget.value,
      })
    } catch (error) {
      onRegisterError(error)
      return
    }
    queryClient.setQueryData(documentDetailsQueryKey(details.id), details)
    void queryClient.invalidateQueries({ queryKey: documentsQueryKey })
    registered.value = details
    if (!isDemoMode() && attachments.value.length > 0) {
      const operations = attachments.value.map(({ id, fileName, file }) => ({
        id,
        kind: 'add' as const,
        fileName,
        file,
      }))
      if (!(await queue.start(details, operations))) return
    }
    isRegistering.value = false
    await finish(details)
  }, onInvalid)

  /** Rejestracja z podsumowania: pełna walidacja, zapis, pliki i przejście do szczegółów. */
  async function register() {
    if (isRegistering.value || registered.value) return
    isRegistering.value = true
    try {
      await submit()
    } finally {
      isRegistering.value = false
    }
  }

  async function retryFiles() {
    if (registered.value && (await queue.retry())) await finish(registered.value)
  }

  return {
    ...form,
    dictionariesQuery,
    readiness,
    stepIndex,
    isSummary,
    goNext,
    goBack,
    register,
    isRegistering,
    registered,
    queue,
    retryFiles,
  }
}
