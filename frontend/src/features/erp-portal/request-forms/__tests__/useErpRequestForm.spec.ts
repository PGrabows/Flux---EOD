import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'

import { type ErpRequestDraftResult, type ErpRequestSubmitResult, erpRequestFormsApi } from '../api'
import { erpBhpAlertFormQueryKey } from '../bhp-alert/api'
import { erpLeaveFormQueryKey } from '../leave/api'
import { erpPersonalDataFormQueryKey } from '../personal-data/api'
import { dispatchBeforeUnload, type ErpFormWrapper, mountForm, selectByName } from './helpers'

vi.mock('vue-sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}))

let wrapper: ErpFormWrapper | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

/** Obietnica rozwiązywana z zewnątrz – „wiszące” żądanie. */
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const DRAFT_RESULT: ErpRequestDraftResult = { id: 'draft-1', savedAt: '2026-11-12T14:31:00' }
const SUBMIT_RESULT: ErpRequestSubmitResult = {
  id: 'req-wni-413',
  number: 'WNI-2026-00413',
  status: 'awaiting-approval',
}

const leaveDialog = () => document.querySelector('[data-testid="erp-form-leave-dialog"]')

async function mountLeave(previousPath?: string) {
  const mounted = await mountForm('leave', '[data-testid="leave-balance"]', previousPath)
  wrapper = mounted.wrapper
  return mounted
}

async function fillLeave(w: ErpFormWrapper) {
  await w.get('input[name="startDate"]').setValue('2026-12-03')
  await w.get('input[name="endDate"]').setValue('2026-12-09')
  selectByName(w, 'substituteId').vm.$emit('update:modelValue', 'emp-00517')
  await flushPromises()
}

describe('useErpRequestForm – wersja robocza', () => {
  it('wysyła migawkę z chwili kliknięcia; edycja w trakcie zapisu zostaje „niezapisana”', async () => {
    const pending = deferred<ErpRequestDraftResult>()
    const draftSpy = vi.spyOn(erpRequestFormsApi, 'saveDraft').mockReturnValue(pending.promise)
    const { wrapper: w } = await mountLeave()
    const notes = w.get<HTMLTextAreaElement>('textarea[name="notes"]')
    await notes.setValue('Wyjazd')

    await w.get('[data-testid="erp-form-draft"]').trigger('click')
    expect(draftSpy).toHaveBeenCalledTimes(1)
    // W trakcie zapisu: „Anuluj” i akcje zapisu nieaktywne.
    expect(w.get('[data-testid="erp-form-cancel"]').attributes('disabled')).toBeDefined()
    await notes.setValue('Wyjazd rodzinny')

    pending.resolve(DRAFT_RESULT)
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Zapisano wersję roboczą.'))
    expect(draftSpy.mock.calls[0]![0].values).toMatchObject({ notes: 'Wyjazd' })
    expect(notes.element.value).toBe('Wyjazd rodzinny')

    await w.get('[data-testid="erp-form-cancel"]').trigger('click')
    await vi.waitFor(() => expect(leaveDialog()).not.toBeNull())
  })

  it('bez edycji w trakcie zapisu – formularz czysty, „Anuluj” bez pytania', async () => {
    vi.spyOn(erpRequestFormsApi, 'saveDraft').mockResolvedValue(DRAFT_RESULT)
    const { wrapper: w, router } = await mountLeave()
    await w.get('textarea[name="notes"]').setValue('Wyjazd')
    await w.get('[data-testid="erp-form-draft"]').trigger('click')
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())

    await w.get('[data-testid="erp-form-cancel"]').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-request-new'))
    expect(leaveDialog()).toBeNull()
  })

  it.each([
    {
      type: 'leave' as const,
      ready: '[data-testid="leave-balance"]',
      queryKey: erpLeaveFormQueryKey,
      field: 'textarea[name="notes"]',
    },
    {
      type: 'personal-data' as const,
      ready: '[data-testid="personal-data-current"]',
      queryKey: erpPersonalDataFormQueryKey,
      field: 'input[name="street"]',
    },
    {
      type: 'bhp-alert' as const,
      ready: '[data-testid="bhp-reaction-times"]',
      queryKey: erpBhpAlertFormQueryKey,
      field: 'textarea[name="description"]',
    },
  ])(
    '$type: odświeżenie danych formularza po zapisie nie czyści wartości',
    async ({ type, ready, queryKey, field }) => {
      vi.spyOn(erpRequestFormsApi, 'saveDraft').mockResolvedValue(DRAFT_RESULT)
      const mounted = await mountForm(type, ready)
      wrapper = mounted.wrapper
      const control = wrapper.get<HTMLInputElement>(field)
      await control.setValue('Wpisany tekst')
      await wrapper.get('[data-testid="erp-form-draft"]').trigger('click')
      await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())

      mounted.queryClient.setQueryData(queryKey, (data: { asOf: string } | undefined) =>
        data ? { ...data, asOf: '2026-11-12T15:00:00' } : data,
      )
      await flushPromises()
      expect(control.element.value).toBe('Wpisany tekst')
    },
  )
})

describe('useErpRequestForm – złożenie', () => {
  it('podwójne kliknięcie „Złóż wniosek” wysyła jeden wniosek', async () => {
    const pending = deferred<ErpRequestSubmitResult>()
    const submitSpy = vi.spyOn(erpRequestFormsApi, 'submit').mockReturnValue(pending.promise)
    const { wrapper: w, router } = await mountLeave()
    await fillLeave(w)

    const form = w.get('[data-testid="erp-request-form"]')
    await Promise.all([form.trigger('submit'), form.trigger('submit')])
    await vi.waitFor(() => expect(submitSpy).toHaveBeenCalledTimes(1))
    await form.trigger('submit')
    expect(w.get('[data-testid="erp-form-cancel"]').attributes('disabled')).toBeDefined()

    pending.resolve(SUBMIT_RESULT)
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-requests'))
    expect(submitSpy).toHaveBeenCalledTimes(1)
  })

  it('nieudane przejście po złożeniu: formularz zostaje bez „niezapisanych zmian”', async () => {
    vi.spyOn(erpRequestFormsApi, 'submit').mockResolvedValue(SUBMIT_RESULT)
    const { wrapper: w, router } = await mountLeave()
    router.beforeEach((to) => to.name !== 'erp-requests')
    await fillLeave(w)
    expect(dispatchBeforeUnload().defaultPrevented).toBe(true)

    await w.get('[data-testid="erp-request-form"]').trigger('submit')
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('erp-request-form')
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false)

    // Kolejna zmiana – znów pytamy (flaga „wolno wyjść” nie została na stałe).
    await w.get('textarea[name="notes"]').setValue('Dopisek')
    expect(dispatchBeforeUnload().defaultPrevented).toBe(true)
  })
})

describe('useErpRequestForm – porzucenie zmian', () => {
  it('beforeunload: pyta przy zmianach, nie pyta po zapisie wersji roboczej', async () => {
    vi.spyOn(erpRequestFormsApi, 'saveDraft').mockResolvedValue(DRAFT_RESULT)
    const { wrapper: w } = await mountLeave()
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false)

    await w.get('textarea[name="notes"]').setValue('Wyjazd')
    expect(dispatchBeforeUnload().defaultPrevented).toBe(true)

    await w.get('[data-testid="erp-form-draft"]').trigger('click')
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(dispatchBeforeUnload().defaultPrevented).toBe(false)
  })

  it('zmiana rodzaju formularza w tej samej trasie – dialog, po potwierdzeniu nowy formularz', async () => {
    const { wrapper: w, router } = await mountLeave()
    await w.get('textarea[name="notes"]').setValue('Wyjazd')

    await router.push('/erp-portal/requests/new/ideabox')
    await vi.waitFor(() => expect(leaveDialog()).not.toBeNull())
    expect(router.currentRoute.value.params.type).toBe('leave')

    document.querySelector<HTMLElement>('[data-testid="erp-form-leave-confirm"]')!.click()
    await vi.waitFor(() => expect(router.currentRoute.value.params.type).toBe('ideabox'))
  })

  it('zmiana tylko wariantu (`?variant=`) – bez pytania', async () => {
    const { wrapper: w, router } = await mountLeave()
    await w.get('textarea[name="notes"]').setValue('Wyjazd')
    await router.push('/erp-portal/requests/new/leave?variant=x')
    expect(router.currentRoute.value.query.variant).toBe('x')
    expect(leaveDialog()).toBeNull()
  })

  it('„Wstecz” po potwierdzeniu cofa w historii (bez nowego wpisu)', async () => {
    const { wrapper: w, router } = await mountLeave('/erp-portal/requests/new')
    await w.get('textarea[name="notes"]').setValue('Wyjazd')

    router.back()
    await vi.waitFor(() => expect(leaveDialog()).not.toBeNull())
    expect(router.currentRoute.value.name).toBe('erp-request-form')

    document.querySelector<HTMLElement>('[data-testid="erp-form-leave-confirm"]')!.click()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-request-new'))
    // Formularz nadal jest „dalej” w historii – potwierdzenie nie dołożyło wpisu.
    router.forward()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-request-form'))
  })

  it('nieudane przejście po potwierdzeniu – formularz znów pilnuje zmian', async () => {
    const { wrapper: w, router } = await mountLeave()
    await w.get('textarea[name="notes"]').setValue('Wyjazd')
    router.beforeEach((to) => to.name !== 'erp-dashboard')

    await router.push('/erp-portal/dashboard')
    await vi.waitFor(() => expect(leaveDialog()).not.toBeNull())
    document.querySelector<HTMLElement>('[data-testid="erp-form-leave-confirm"]')!.click()
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('erp-request-form')
    expect(dispatchBeforeUnload().defaultPrevented).toBe(true)
  })
})
