import { format } from 'date-fns'
import { useField, useForm } from 'vee-validate'
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { toast } from 'vue-sonner'

import { getBudgetRemaining, useBudgetsQuery } from '@/features/budgets'
import { toTypedSchema } from '@/lib/zod-typed-schema'

import { useCreateDocumentMutation, useDocumentFormDictionariesQuery } from '../api/documentCreate'
import {
  createDocumentFormSchema,
  createEmptyDocumentForm,
  DOCUMENT_FORM_STEPS,
  type DocumentFormFieldName,
} from '../documentFormSchema'
import { DocumentActionError } from '../errors'
import type { BudgetOption } from '../types'
import {
  calculateGross,
  calculatePoRemaining,
  getBudgetCheck,
  parseFormAmount,
} from '../utils/amount'
import { type AttachmentDraft, getRegistrationReadiness } from '../utils/documentCreate'

/** Indeks „kroku” podsumowania – po czterech krokach kreatora. */
const DOCUMENT_FORM_SUMMARY_STEP = DOCUMENT_FORM_STEPS.length

/**
 * Pole formularza dla komponentu sekcji (formularz z `useForm` przodka). Błąd pokazujemy
 * dopiero po opuszczeniu pola albo po próbie przejścia dalej/rejestracji. Obiekt reaktywny –
 * w szablonie działa `v-model="field.value"`.
 */
export function useDocumentFormField(name: DocumentFormFieldName) {
  const { value, errorMessage, meta, handleBlur } = useField<string>(name)
  return reactive({
    value,
    error: computed(() => (meta.touched ? errorMessage.value : undefined)),
    onBlur: (event?: Event) => handleBlur(event, true),
  })
}

/**
 * Stan kreatora „Dodaj dokument”: jeden formularz VeeValidate + Zod dla wszystkich kroków
 * (wartości zostają przy przechodzeniu między krokami), słowniki, budżety roku daty
 * rejestracji (Z4), wyliczenia i rejestracja.
 */
export function useDocumentCreateForm({ onInvalid }: { onInvalid?: () => void } = {}) {
  const today = format(new Date(), 'yyyy-MM-dd')

  const dictionariesQuery = useDocumentFormDictionariesQuery()
  const budgetYear = ref(Number(today.slice(0, 4)))
  const budgetsQuery = useBudgetsQuery(budgetYear)

  const recipients = computed(() => dictionariesQuery.data.value?.recipients ?? [])
  const contractors = computed(() => dictionariesQuery.data.value?.contractors ?? [])
  const budgetOptions = computed<BudgetOption[]>(() =>
    (budgetsQuery.data.value?.budgets ?? []).map((budget) => ({
      code: budget.code,
      name: budget.name,
      limit: budget.limit,
      remaining: getBudgetRemaining(budget),
    })),
  )

  const schema = computed(() =>
    createDocumentFormSchema({
      recipients: recipients.value.map((recipient) => recipient.name),
      contractors: contractors.value.map((contractor) => contractor.name),
      takenNumbers: dictionariesQuery.data.value?.takenNumbers ?? [],
      budgets: budgetOptions.value,
    }),
  )

  const { values, validateField, setFieldTouched, handleSubmit } = useForm({
    validationSchema: computed(() => toTypedSchema(schema.value)),
    initialValues: createEmptyDocumentForm(today),
    keepValuesOnUnmount: true,
  })

  // Z4: budżety z roku daty rejestracji (niepełna data nie zmienia roku).
  watch(
    () => values.registeredAt,
    (date) => {
      const year = Number(date?.slice(0, 4))
      if (year >= 2000 && year <= 2100) budgetYear.value = year
    },
  )

  const gross = computed(() =>
    calculateGross(parseFormAmount(values.netAmount ?? ''), Number(values.vatRate)),
  )
  const poRemaining = computed(() =>
    calculatePoRemaining(parseFormAmount(values.poAmount ?? ''), gross.value),
  )
  const selectedBudget = computed(
    () => budgetOptions.value.find((budget) => budget.code === values.budgetCode) ?? null,
  )
  const budgetCheck = computed(() =>
    getBudgetCheck(gross.value, selectedBudget.value, values.currency ?? ''),
  )

  const attachments = ref<AttachmentDraft[]>([])

  const readiness = computed(() => {
    const result = schema.value.safeParse(values)
    const invalid = new Set(result.error?.issues.map((issue) => String(issue.path[0])) ?? [])
    return getRegistrationReadiness(invalid, {
      requiresJustification: budgetCheck.value?.exceeded === true,
      attachmentsCount: attachments.value.length,
    })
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

  const router = useRouter()
  const mutation = useCreateDocumentMutation()

  /** Rejestracja (z podsumowania): pełna walidacja, zapis, toast i przejście do szczegółów. */
  const register = handleSubmit(async (formValues) => {
    const budget = selectedBudget.value
    if (mutation.isPending.value || budget === null) return
    try {
      const details = await mutation.mutateAsync({
        values: formValues,
        attachments: attachments.value,
        budget,
      })
      toast.success(`Zarejestrowano dokument ${details.number}.`)
      await router.push({ name: 'document-details', params: { id: details.id } })
    } catch (error) {
      toast.error(
        error instanceof DocumentActionError
          ? error.message
          : 'Nie udało się zarejestrować dokumentu. Spróbuj ponownie.',
      )
    }
  }, onInvalid)

  return {
    dictionariesQuery,
    budgetsQuery,
    recipients,
    contractors,
    budgetOptions,
    gross,
    poRemaining,
    budgetCheck,
    attachments,
    readiness,
    stepIndex,
    isSummary,
    goNext,
    goBack,
    register,
    isRegistering: mutation.isPending,
  }
}
