import { useEventListener } from '@vueuse/core'
import { type FormOptions, type GenericObject, useField, useForm } from 'vee-validate'
import {
  computed,
  type MaybeRefOrGetter,
  nextTick,
  onScopeDispose,
  reactive,
  type Ref,
  ref,
  shallowRef,
  toValue,
  useId,
  watch,
} from 'vue'
import {
  isNavigationFailure,
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  type RouteLocationNormalized,
  type RouteLocationRaw,
  useRouter,
} from 'vue-router'
import { toast } from 'vue-sonner'
import type { z } from 'zod'

import { toTypedSchema } from '@/lib/zod-typed-schema'

import { ERP_REQUEST_CATALOG_ROUTE, ERP_REQUESTS_ROUTE } from '../../constants'
import type { ErpRequestFormType } from '../../request-form-types'
import {
  type ErpRequestSubmitResult,
  useErpRequestDraftMutation,
  useErpRequestSubmitMutation,
} from '../api'

/** Dane wysyłki: wartości (bez plików) i załączniki. */
export interface ErpRequestPayload {
  values: unknown
  files?: readonly File[]
}

/** Schemat wartości formularza – obiekt (wejście i wyjście). */
export type ErpRequestFormSchema = z.ZodType<GenericObject, GenericObject>

export interface UseErpRequestFormOptions<TSchema extends ErpRequestFormSchema, TContext> {
  type: ErpRequestFormType
  /** Schemat Zod wartości formularza (może zależeć od danych – np. saldo, święta). */
  schema: MaybeRefOrGetter<TSchema>
  /**
   * Dane formularza z serwera (`undefined` – jeszcze nie wczytane). Wartości startowe zależne
   * od nich ustawiane są raz – po pierwszym wczytaniu, jeśli formularz jest jeszcze czysty;
   * późniejsze odświeżenia danych (np. po zapisie wersji roboczej) nie zmieniają formularza.
   */
  context?: Readonly<Ref<TContext | undefined>>
  /** Wartości startowe – na podstawie danych z serwera (przed wczytaniem: `undefined`). */
  initialValues: (context: TContext | undefined) => z.input<TSchema>
  /** Wartości po walidacji → dane wysyłki (np. dołożenie wyliczonych dni, wydzielenie plików). */
  toPayload?: (values: z.output<TSchema>) => ErpRequestPayload
  /** Bieżące (niezwalidowane) wartości → dane wersji roboczej. */
  toDraftPayload?: (values: z.input<TSchema>) => ErpRequestPayload
  /** Toast po złożeniu, domyślnie „Złożono wniosek WNI-2026-00413.”. */
  submittedMessage?: (result: ErpRequestSubmitResult) => string
  /** Dokąd po złożeniu – domyślnie lista Wniosków. */
  submittedRoute?: RouteLocationRaw
}

/**
 * Sterowanie szkieletem `ErpRequestFormLayout` – obiekt reaktywny (refy rozpakowane), więc
 * można go przekazać jako prop.
 */
export interface ErpRequestFormController {
  type: ErpRequestFormType
  /** `id` elementu `<form>` – przyciski i fokus pierwszego błędu. */
  formId: string
  isSubmitting: boolean
  isSavingDraft: boolean
  /** Trwa złożenie albo zapis wersji roboczej – akcje formularza nieaktywne. */
  isBusy: boolean
  /** Formularz zmieniony względem wartości początkowych / ostatniej wersji roboczej. */
  isDirty: boolean
  /** Dialog „Porzucić zmiany?” (Anuluj lub nawigacja przy niezapisanych zmianach). */
  leaveDialogOpen: boolean
  submit: (event?: Event) => Promise<void>
  saveDraft: () => Promise<void>
  cancel: () => Promise<void>
  confirmLeave: () => Promise<void>
  stayOnPage: () => void
}

/**
 * Pole formularza dla komponentu formularza (formularz z `useForm` przodka). Błąd pokazujemy
 * dopiero po opuszczeniu pola albo po próbie wysłania (`handleSubmit` oznacza wszystkie pola
 * jako dotknięte). Obiekt reaktywny – w szablonie działa `v-model="field.value"`.
 */
export function useErpFormField<TValue = string>(name: string) {
  const { value, errorMessage, meta, handleBlur } = useField<TValue>(name)
  return reactive({
    value,
    error: computed(() => (meta.touched ? errorMessage.value : undefined)),
    onBlur: (event?: Event) => handleBlur(event, true),
  })
}

/**
 * Migawka wartości formularza: kopia płytka z kopiami tablic (np. lista plików, osób).
 * Pliki (`File`) i pozostałe obiekty – po referencji (niezmienne w formularzu).
 */
function snapshotValues<T extends GenericObject>(values: T): T {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, Array.isArray(value) ? [...value] : value]),
  ) as T
}

/** Nawigacja w toku – cel (do ponowienia po potwierdzeniu) albo krok w historii („Wstecz”). */
type PendingLeave = { kind: 'push'; target: string } | { kind: 'history'; delta: number }

/**
 * Wspólna logika formularza wniosku Portalu ERP: VeeValidate + Zod, wartości startowe z danych
 * serwera, złożenie i wersja robocza przez mutacje (mock API), toasty, przejście do listy
 * Wniosków po złożeniu, fokus na pierwszym błędnym polu oraz potwierdzenie porzucenia zmian
 * (dialog przy „Anuluj” i nawigacji – także zmianie rodzaju formularza w tej samej trasie;
 * przy zamknięciu karty – `beforeunload`).
 */
export function useErpRequestForm<TSchema extends ErpRequestFormSchema, TContext = never>(
  options: UseErpRequestFormOptions<TSchema, TContext>,
) {
  type Input = z.input<TSchema>
  type Output = z.output<TSchema>
  // Pełne wartości formularza są poprawnymi wartościami „częściowymi” VeeValidate.
  type FormValues = NonNullable<FormOptions<Input, Output>['initialValues']>

  const form = useForm<Input, Output>({
    validationSchema: computed(() => toTypedSchema(toValue(options.schema))),
    initialValues: options.initialValues(options.context?.value) as FormValues,
    keepValuesOnUnmount: true,
  })
  const { values, meta, handleSubmit, resetForm, setValues } = form

  // Wartości startowe zależne od danych serwera – jednorazowo, po pierwszym wczytaniu.
  if (options.context && options.context.value === undefined) {
    const stop = watch(options.context, (context) => {
      if (context === undefined) return
      stop()
      if (!meta.value.dirty) resetForm({ values: options.initialValues(context) as FormValues })
    })
  }

  const formId = `erp-request-form-${useId()}`
  const router = useRouter()
  const submitMutation = useErpRequestSubmitMutation()
  const draftMutation = useErpRequestDraftMutation()
  const draftId = ref<string | null>(null)

  /** Fokus na pierwszym polu z błędem (po wyrenderowaniu komunikatów). */
  async function focusFirstError() {
    await nextTick()
    document.getElementById(formId)?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }

  // Po złożeniu albo potwierdzeniu porzucenia – nawigacja bez pytania.
  const allowLeave = ref(false)
  const isDirty = computed(() => meta.value.dirty && !allowLeave.value)
  // Ustawiana synchronicznie przy kliknięciu – drugie kliknięcie w trakcie walidacji nie wysyła.
  const submitLock = ref(false)
  const isSubmitting = computed(() => submitLock.value || submitMutation.isPending.value)
  const isBusy = computed(() => isSubmitting.value || draftMutation.isPending.value)

  /** Nawigacja z informacją o powodzeniu (odrzucona przez guard / błąd → `false`). */
  async function navigate(target: RouteLocationRaw): Promise<boolean> {
    try {
      return !isNavigationFailure(await router.push(target))
    } catch {
      return false
    }
  }

  const validateAndSubmit = handleSubmit(
    async (validValues) => {
      const payload = options.toPayload?.(validValues) ?? { values: validValues }
      let result: ErpRequestSubmitResult
      try {
        result = await submitMutation.mutateAsync({ type: options.type, ...payload })
      } catch {
        toast.error('Nie udało się wysłać wniosku. Spróbuj ponownie.')
        return
      }
      allowLeave.value = true
      toast.success(options.submittedMessage?.(result) ?? `Złożono wniosek ${result.number}.`)
      if (!(await navigate(options.submittedRoute ?? ERP_REQUESTS_ROUTE))) {
        // Wniosek jest już na serwerze – formularz zostaje, ale bez „niezapisanych zmian”.
        allowLeave.value = false
        resetForm({ values: snapshotValues(values) as FormValues })
      }
    },
    () => focusFirstError(),
  )

  async function submit(event?: Event) {
    if (isBusy.value) return
    submitLock.value = true
    try {
      await validateAndSubmit(event)
    } finally {
      submitLock.value = false
    }
  }

  /**
   * Wersja robocza – bez walidacji wymagalności. Wysyłana jest migawka wartości z chwili
   * kliknięcia; po zapisie staje się punktem odniesienia „niezapisanych zmian”, a edycje
   * wprowadzone w trakcie zapisu zostają (formularz pozostaje wtedy „brudny”).
   */
  async function saveDraft() {
    if (isBusy.value) return
    const snapshot = snapshotValues(values) as Input
    const payload = options.toDraftPayload?.(snapshot) ?? { values: snapshot }
    try {
      const result = await draftMutation.mutateAsync({
        type: options.type,
        draftId: draftId.value,
        ...payload,
      })
      draftId.value = result.id
    } catch {
      toast.error('Nie udało się zapisać wersji roboczej. Spróbuj ponownie.')
      return
    }
    const current = snapshotValues(values) as FormValues
    // VeeValidate kopiuje wartości (klona – pliki `File` zostają referencjami).
    resetForm({ values: snapshot as FormValues })
    setValues(current, false)
    toast.success('Zapisano wersję roboczą.')
  }

  const leaveDialogOpen = ref(false)
  const pendingLeave = shallowRef<PendingLeave | null>(null)

  // Ostatni krok w historii („Wstecz”/„Dalej”) – po potwierdzeniu porzucenia powtarzamy go
  // zamiast dokładać nowy wpis historii. Router obsługuje krok wcześniej niż nasze guardy.
  let lastHistoryStep: { fullPath: string; delta: number } | null = null
  const removeHistoryListener = router.options.history.listen((to, _from, info) => {
    lastHistoryStep = info.delta ? { fullPath: to, delta: info.delta } : null
  })
  onScopeDispose(removeHistoryListener)

  function guardLeave(to: RouteLocationNormalized) {
    const historyStep = lastHistoryStep?.fullPath === to.fullPath ? lastHistoryStep : null
    lastHistoryStep = null
    if (!isDirty.value) return true
    pendingLeave.value = historyStep
      ? { kind: 'history', delta: historyStep.delta }
      : { kind: 'push', target: to.fullPath }
    leaveDialogOpen.value = true
    return false
  }

  onBeforeRouteLeave((to) => guardLeave(to))
  // Ta sama trasa z innym rodzajem formularza (`/requests/new/:type`) – widok podmienia formularz.
  onBeforeRouteUpdate((to, from) => (to.params.type === from.params.type ? true : guardLeave(to)))

  useEventListener(window, 'beforeunload', (event: BeforeUnloadEvent) => {
    if (!isDirty.value) return
    event.preventDefault()
    // Starsze przeglądarki wymagają ustawienia `returnValue`.
    event.returnValue = ''
  })

  /** „Anuluj” – powrót do katalogu „Nowy wniosek” (przy zmianach – przez dialog). */
  async function cancel() {
    if (isBusy.value) return
    await router.push(ERP_REQUEST_CATALOG_ROUTE)
  }

  async function confirmLeave() {
    const pending = pendingLeave.value ?? { kind: 'push', target: ERP_REQUEST_CATALOG_ROUTE }
    pendingLeave.value = null
    leaveDialogOpen.value = false
    allowLeave.value = true
    if (pending.kind === 'push') {
      if (!(await navigate(pending.target))) allowLeave.value = false
      return
    }
    // Krok w historii nie zwraca wyniku – porażkę (np. inny guard) zgłasza `afterEach`.
    const removeAfterEach = router.afterEach((_to, _from, failure) => {
      removeAfterEach()
      if (failure) allowLeave.value = false
    })
    router.go(pending.delta)
  }

  function stayOnPage() {
    leaveDialogOpen.value = false
    pendingLeave.value = null
  }

  const controller: ErpRequestFormController = reactive({
    type: options.type,
    formId,
    isSubmitting,
    isSavingDraft: computed(() => draftMutation.isPending.value),
    isBusy,
    isDirty,
    leaveDialogOpen,
    submit,
    saveDraft,
    cancel,
    confirmLeave,
    stayOnPage,
  })

  return { ...form, controller, focusFirstError }
}
