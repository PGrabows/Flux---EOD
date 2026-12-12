import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'

import { erpRequestFormsApi } from '../../api'
import {
  errorOf,
  type ErpFormWrapper,
  mountForm as mountRequestForm,
  selectByName,
} from '../../__tests__/helpers'
import { leaveFormContextSchema } from '../schemas'

vi.mock('vue-sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}))

let wrapper: ErpFormWrapper | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.mocked(toast.success).mockClear()
  vi.mocked(toast.error).mockClear()
})

/** Formularz przez layout portalu (RouterView) – guardy trasy działają. */
async function mountForm() {
  const mounted = await mountRequestForm('leave', '[data-testid="leave-balance"]')
  wrapper = mounted.wrapper
  return mounted
}

async function fillValidForm(w: ErpFormWrapper) {
  await w.get('input[name="startDate"]').setValue('2026-12-03')
  await w.get('input[name="endDate"]').setValue('2026-12-09')
  selectByName(w, 'substituteId').vm.$emit('update:modelValue', 'emp-00517')
  await w.get('textarea[name="notes"]').setValue('Wyjazd rodzinny.')
  await flushPromises()
}

describe('LeaveRequestForm', () => {
  it('renderuje treść z Figmy: nagłówek, akcje, sekcje, saldo i przebieg akceptacji', async () => {
    const { wrapper: w } = await mountForm()

    expect(w.get('h1').text()).toBe('Wniosek urlopowy')
    expect(w.get('[data-testid="erp-page-back"]').attributes('href')).toBe(
      '/erp-portal/requests/new',
    )
    expect(w.text()).toContain('Wypełnij dane wniosku. Pola oznaczone * są obowiązkowe.')
    expect(w.get('[data-testid="erp-form-actions"]').text()).toMatch(
      /Anuluj\s*Zapisz wersję roboczą\s*Złóż wniosek/,
    )
    expect(w.findAll('form h2').map((h) => h.text().trim())).toEqual([
      'Termin i rodzaj urlopu',
      'Zastępstwo i uwagi',
      'Saldo urlopu',
      'Przebieg akceptacji',
    ])
    expect(w.findAll('label').map((label) => label.text().replace(/\s+/g, ' '))).toEqual([
      'Rodzaj urlopu *',
      'Data od *',
      'Data do *',
      'Liczba dni roboczych · auto',
      'Zastępca *',
      'Osoba akceptująca · auto',
      'Uwagi · opcjonalnie',
    ])
    // Wartości startowe: rodzaj „Urlop wypoczynkowy”, reszta pusta; akceptujący – przełożony.
    expect(selectByName(w, 'leaveType').text()).toContain('Urlop wypoczynkowy')
    expect(w.get('[data-testid="leave-workdays"]').text()).toBe('—')
    expect(w.get('[data-testid="leave-approver"]').text()).toBe('Anna Kowalska, Finanse')
    expect(w.get('[data-testid="leave-balance"]').text()).toContain('2026')
    expect(w.get('[data-testid="leave-available"]').text()).toBe('14 dni')
    expect(w.get('[data-testid="leave-request"]').text()).toBe('0 dni')
    expect(w.get('[data-testid="leave-remaining"]').text()).toContain('14 dni')
    expect(
      w.findAll('[data-testid="erp-process-step"]').map((step) =>
        step
          .findAll('p')
          .map((p) => p.text())
          .join(' '),
      ),
    ).toEqual([
      'Ty — złożenie wniosku po kliknięciu „Złóż wniosek”',
      'Anna Kowalska — przełożony akceptacja, ok. 1 dzień',
      'Dział kadr — potwierdzenie ok. 1 dzień',
    ])
  })

  it('daty z Figmy (3–9 gru 2026) → 5 dni roboczych, saldo −5 dni, pozostanie 9 dni', async () => {
    const { wrapper: w } = await mountForm()
    await fillValidForm(w)

    expect(w.get('[data-testid="leave-workdays"]').text()).toBe('5')
    expect(w.get('[data-testid="leave-request"]').text()).toBe('−5 dni')
    expect(w.get('[data-testid="leave-remaining"]').text()).toContain('9 dni')
    expect(w.get('[data-testid="leave-remaining"]').attributes('data-exceeded')).toBe('false')
  })

  it('pusty formularz: błędy wymaganych pól, aria i fokus na pierwszym błędzie', async () => {
    const submitSpy = vi.spyOn(erpRequestFormsApi, 'submit')
    const { wrapper: w } = await mountForm()

    await w.get('[data-testid="erp-request-form"]').trigger('submit')
    await vi.waitFor(() => expect(errorOf(w, 'Data od')?.exists()).toBe(true))

    expect(errorOf(w, 'Data od')?.text()).toBe('Podaj datę rozpoczęcia urlopu')
    expect(errorOf(w, 'Data do')?.text()).toBe('Podaj datę zakończenia urlopu')
    expect(errorOf(w, 'Zastępca')?.text()).toBe('Wybierz zastępcę')
    expect(errorOf(w, 'Uwagi')?.exists()).toBe(false)

    const start = w.get('input[name="startDate"]')
    expect(start.attributes('aria-invalid')).toBe('true')
    expect(document.getElementById(start.attributes('aria-describedby')!)?.textContent).toContain(
      'Podaj datę rozpoczęcia urlopu',
    )
    await vi.waitFor(() => expect(document.activeElement).toBe(start.element))
    expect(submitSpy).not.toHaveBeenCalled()
  })

  it('data do < data od oraz przekroczenie salda – błąd przy „Data do”', async () => {
    const { wrapper: w } = await mountForm()
    await fillValidForm(w)

    await w.get('input[name="endDate"]').setValue('2026-12-01')
    await w.get('input[name="endDate"]').trigger('blur')
    await vi.waitFor(() =>
      expect(errorOf(w, 'Data do')?.text()).toBe('Data do nie może być wcześniejsza niż data od'),
    )

    // 1–31 gru 2026: 21 dni roboczych (bez 24–25 gru) > 14 dostępnych.
    await w.get('input[name="startDate"]').setValue('2026-12-01')
    await w.get('input[name="endDate"]').setValue('2026-12-31')
    expect(w.get('[data-testid="leave-workdays"]').text()).toBe('21')
    await vi.waitFor(() =>
      expect(errorOf(w, 'Data do')?.text()).toBe(
        'Wniosek przekracza dostępne saldo urlopu (14 dni)',
      ),
    )
    expect(w.get('[data-testid="leave-remaining"]').text()).toContain('−7 dni')
    expect(w.get('[data-testid="leave-remaining"]').attributes('data-exceeded')).toBe('true')

    // Urlop bezpłatny nie zmniejsza salda – błąd znika po zmianie rodzaju.
    selectByName(w, 'leaveType').vm.$emit('update:modelValue', 'unpaid')
    await vi.waitFor(() => expect(errorOf(w, 'Data do')?.exists()).toBe(false))
    expect(w.get('[data-testid="leave-request"]').text()).toBe('nie dotyczy')
  })

  it('złożenie: mutacja z danymi wniosku, toast i przejście do listy Wniosków', async () => {
    const submitSpy = vi.spyOn(erpRequestFormsApi, 'submit')
    const { wrapper: w, router } = await mountForm()
    await fillValidForm(w)

    await w.get('[data-testid="erp-request-form"]').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-requests'))

    expect(submitSpy).toHaveBeenCalledTimes(1)
    expect(submitSpy.mock.calls[0]![0]).toEqual({
      type: 'leave',
      values: {
        leaveType: 'annual',
        startDate: '2026-12-03',
        endDate: '2026-12-09',
        substituteId: 'emp-00517',
        notes: 'Wyjazd rodzinny.',
        workdays: 5,
        approverId: 'emp-00105',
      },
    })
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringMatching(/^Złożono wniosek WNI-2026-\d{5}\.$/),
    )
    // Po złożeniu nawigacja bez pytania o porzucenie zmian.
    expect(document.querySelector('[data-testid="erp-form-leave-dialog"]')).toBeNull()
  })

  it('błąd wysyłki – toast błędu, zostajemy na formularzu', async () => {
    vi.spyOn(erpRequestFormsApi, 'submit').mockRejectedValueOnce(new Error('500'))
    const { wrapper: w, router } = await mountForm()
    await fillValidForm(w)

    await w.get('[data-testid="erp-request-form"]').trigger('submit')
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Nie udało się wysłać wniosku. Spróbuj ponownie.'),
    )
    expect(router.currentRoute.value.name).toBe('erp-request-form')
  })

  it('wersja robocza: zapis bez walidacji, toast, zostajemy; potem „Anuluj” bez pytania', async () => {
    const draftSpy = vi.spyOn(erpRequestFormsApi, 'saveDraft')
    const { wrapper: w, router } = await mountForm()
    await w.get('textarea[name="notes"]').setValue('Szkic')

    await w.get('[data-testid="erp-form-draft"]').trigger('click')
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Zapisano wersję roboczą.'))

    expect(draftSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'leave',
        draftId: null,
        values: expect.objectContaining({ notes: 'Szkic', startDate: '' }),
      }),
    )
    expect(router.currentRoute.value.name).toBe('erp-request-form')
    expect(w.find('[data-testid="erp-form-error"]').exists()).toBe(false)

    await w.get('[data-testid="erp-form-cancel"]').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-request-new'))
  })

  it('„Anuluj” bez zmian wraca do katalogu', async () => {
    const { wrapper: w, router } = await mountForm()
    await w.get('[data-testid="erp-form-cancel"]').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-request-new'))
  })

  it('„Anuluj” ze zmianami: dialog – „Wróć do formularza” zostaje, „Porzuć zmiany” wychodzi', async () => {
    const { wrapper: w, router } = await mountForm()
    await w.get('textarea[name="notes"]').setValue('Zmiana')

    await w.get('[data-testid="erp-form-cancel"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('erp-request-form')
    const dialog = () => document.querySelector('[data-testid="erp-form-leave-dialog"]')
    expect(dialog()?.textContent).toContain('Porzucić zmiany?')

    document.querySelector<HTMLElement>('[data-testid="erp-form-leave-stay"]')!.click()
    await flushPromises()
    await vi.waitFor(() => expect(dialog()).toBeNull())
    expect(router.currentRoute.value.name).toBe('erp-request-form')

    // Nawigacja z zewnątrz (np. zakładka „Pulpit”) – ta sama ochrona.
    await router.push({ name: 'erp-dashboard' })
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('erp-request-form')
    expect(dialog()).not.toBeNull()

    document.querySelector<HTMLElement>('[data-testid="erp-form-leave-confirm"]')!.click()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-dashboard'))
  })

  it('błąd danych formularza – stan błędu z ponowieniem, akcje zapisu nieaktywne', async () => {
    vi.spyOn(leaveFormContextSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    wrapper = (await mountRequestForm('leave', '[data-testid="erp-error"]')).wrapper

    expect(wrapper.get('[data-testid="erp-error"]').text()).toContain(
      'Nie udało się wczytać formularza.',
    )
    expect(wrapper.get('[data-testid="erp-form-submit"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="erp-form-draft"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="erp-error"] button').trigger('click')
    await vi.waitFor(() =>
      expect(wrapper!.find('[data-testid="leave-balance"]').exists()).toBe(true),
    )
  })
})
