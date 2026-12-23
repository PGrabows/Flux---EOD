import { useQueryClient } from '@tanstack/vue-query'
import { useField, useForm } from 'vee-validate'
import { computed, nextTick, reactive, ref, type Ref } from 'vue'

import { getApiErrorFields } from '@/api/errors'
import { isDemoMode } from '@/config/demo'
import { DEFAULT_BUDGET_YEAR, getBudgetRemaining, useBudgetsQuery } from '@/features/budgets'
import { toTypedSchema } from '@/lib/zod-typed-schema'

import {
  type DocumentFormDictionaries,
  documentFormDictionariesQueryKey,
} from '../api/documentCreate'
import type { EditableDocument } from '../apiSchemas'
import { PARTY_ROLE_LABELS } from '../constants'
import {
  createDocumentFormSchema,
  DOCUMENT_FORM_FIELD_LABELS,
  type DocumentFormFieldName,
  type DocumentFormValues,
  getRequiredFields,
} from '../documentFormSchema'
import type { BudgetOption } from '../types'
import {
  calculateGross,
  calculatePoRemaining,
  getBudgetCheck,
  parseFormAmount,
} from '../utils/amount'
import type { ContractorEntry } from '../utils/contractors'
import type { AttachmentDraft, RecipientEntry } from '../utils/documentCreate'
import { getPartyRoles, toFormField } from '../utils/documentForm'

/**
 * Pole formularza dla komponentu sekcji (formularz z `useForm` przodka). Błąd pokazujemy
 * dopiero po opuszczeniu pola albo po próbie przejścia dalej/zapisu. Obiekt reaktywny –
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

export interface UseDocumentFormOptions {
  dictionaries: Ref<DocumentFormDictionaries | undefined>
  initialValues: DocumentFormValues
  /** Edytowany dokument; brak – rejestracja nowego. */
  original?: Ref<EditableDocument>
}

/** Wspólny stan formularza rejestracji i edycji: walidacja, słowniki i wyliczenia. */
export function useDocumentForm({ dictionaries, initialValues, original }: UseDocumentFormOptions) {
  const queryClient = useQueryClient()

  // Obecny odbiorca mógł stracić aktywne konto – serwer sprawdza go dopiero przy zmianie.
  const recipients = computed<RecipientEntry[]>(() => {
    const active = dictionaries.value?.recipients ?? []
    const current = original?.value.recipient
    if (!current || active.some(({ id }) => id === current.id)) return active
    return [
      ...active,
      { id: current.id, name: current.name, department: current.department?.name ?? null },
    ]
  })
  const contractors = computed(() => dictionaries.value?.contractors ?? [])

  // Budżety nie mają backendu: poza demo użytkownik wpisuje kod, a stanu budżetu nie znamy.
  const budgetsQuery = isDemoMode() ? useBudgetsQuery(DEFAULT_BUDGET_YEAR) : null
  const budgets = computed<BudgetOption[] | null>(
    () =>
      budgetsQuery &&
      (budgetsQuery.data.value?.budgets ?? []).map((budget) => ({
        code: budget.code,
        name: budget.name,
        limit: budget.limit,
        remaining: getBudgetRemaining(budget),
      })),
  )
  const budgetsStatus = computed(() => budgetsQuery?.status.value ?? 'success')

  const context = computed(() => ({
    recipients: recipients.value.map(({ id }) => id),
    contractors: contractors.value.map(({ label }) => label),
    budgets: budgets.value,
    titleRequired: original !== undefined,
  }))
  const schema = computed(() => createDocumentFormSchema(context.value))

  const form = useForm<DocumentFormValues, DocumentFormValues>({
    validationSchema: computed(() => toTypedSchema(schema.value)),
    initialValues,
    keepValuesOnUnmount: true,
  })
  const { values, setFieldError, setFieldValue } = form

  const requiredFields = computed(() => getRequiredFields(values, context.value))
  const partyRoles = computed(() => getPartyRoles(values, original?.value))
  const fieldLabel = (field: DocumentFormFieldName) => {
    if (field === 'seller') return PARTY_ROLE_LABELS[partyRoles.value[0]]
    if (field === 'buyer') return PARTY_ROLE_LABELS[partyRoles.value[1]]
    return DOCUMENT_FORM_FIELD_LABELS[field]
  }

  const gross = computed(() =>
    calculateGross(parseFormAmount(values.netAmount), Number(values.vatRate)),
  )
  const poRemaining = computed(() =>
    calculatePoRemaining(parseFormAmount(values.poAmount), gross.value),
  )
  const selectedBudget = computed(
    () => budgets.value?.find((budget) => budget.code === values.budgetCode) ?? null,
  )
  const budgetCheck = computed(() =>
    getBudgetCheck(gross.value, selectedBudget.value, values.currency),
  )

  const attachments = ref<AttachmentDraft[]>([])

  /** Nowa firma: od razu w słowniku i w polu, z którego ją dodano. */
  async function addContractor(contractor: ContractorEntry, field: 'seller' | 'buyer') {
    queryClient.setQueryData<DocumentFormDictionaries>(documentFormDictionariesQueryKey, (data) =>
      data
        ? {
            ...data,
            contractors: [
              ...data.contractors.filter(({ id }) => id !== contractor.id),
              contractor,
            ].sort((a, b) => a.name.localeCompare(b.name, 'pl')),
          }
        : data,
    )
    // Najpierw schemat z nowym słownikiem, potem wartość – inaczej pole mignęłoby błędem.
    await nextTick()
    setFieldValue(field, contractor.label)
  }

  /**
   * Błędy 422 przy polach; `false`, gdy żadnego nie da się przypisać do pola. Odświeża też
   * słowniki, bo odrzucony wybór mógł się zdezaktualizować (np. nieaktywny odbiorca).
   */
  function showServerErrors(error: unknown): boolean {
    const fields = getApiErrorFields(error).flatMap((name) => toFormField(name, values) ?? [])
    for (const field of fields) setFieldError(field, 'Serwer nie przyjął tej wartości. Popraw ją.')
    if (fields.length > 0) {
      void queryClient.invalidateQueries({ queryKey: documentFormDictionariesQueryKey })
    }
    return fields.length > 0
  }

  return {
    ...form,
    schema,
    recipients,
    contractors,
    budgets,
    budgetsStatus,
    requiredFields,
    partyRoles,
    fieldLabel,
    gross,
    poRemaining,
    selectedBudget,
    budgetCheck,
    attachments,
    addContractor,
    showServerErrors,
  }
}
