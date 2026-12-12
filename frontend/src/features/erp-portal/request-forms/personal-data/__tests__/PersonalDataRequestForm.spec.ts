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
import ErpFileDropzone from '../../components/ErpFileDropzone.vue'
import { personalDataFormContextSchema } from '../schemas'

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
  const mounted = await mountRequestForm('personal-data', '[data-testid="personal-data-current"]')
  wrapper = mounted.wrapper
  return mounted
}

type Wrapper = ErpFormWrapper

async function chooseKind(w: Wrapper, kind: string) {
  selectByName(w, 'changeKind').vm.$emit('update:modelValue', kind)
  await flushPromises()
}

async function fillFigmaAddress(w: Wrapper) {
  await w.get('input[name="effectiveDate"]').setValue('2026-12-01')
  await w.get('input[name="street"]').setValue('ul. Słoneczna 8/15')
  await w.get('input[name="postalCode"]').setValue('31234')
  await w.get('input[name="city"]').setValue('Kraków')
  await flushPromises()
}

const labels = (w: Wrapper) =>
  w.findAll('form label:not(.sr-only)').map((label) => label.text().replace(/\s+/g, ' '))

describe('PersonalDataRequestForm', () => {
  it('renderuje treść z Figmy: nagłówek, akcje, sekcje, obecne dane i panel boczny', async () => {
    const { wrapper: w } = await mountForm()

    expect(w.get('h1').text()).toBe('Zmiana danych osobowych')
    expect(w.text()).toContain('Wskaż, co chcesz zmienić. Pola oznaczone * są obowiązkowe.')
    expect(w.get('[data-testid="erp-form-actions"]').text()).toMatch(
      /Anuluj\s*Zapisz wersję roboczą\s*Złóż wniosek/,
    )
    expect(w.findAll('form h2').map((h) => h.text().trim())).toEqual([
      'Zakres zmiany',
      'Nowe dane',
      'Dokument potwierdzający',
      'Przebieg akceptacji',
      'Dobrze wiedzieć',
    ])
    expect(labels(w)).toEqual([
      'Rodzaj zmiany *',
      'Data obowiązywania zmiany *',
      'Obecne dane · auto',
      'Ulica i numer domu / lokalu *',
      'Kod pocztowy *',
      'Miejscowość *',
      'Adres do korespondencji *',
      'Kraj *',
    ])
    expect(selectByName(w, 'changeKind').text()).toContain('Adres zamieszkania')
    expect(selectByName(w, 'correspondenceMode').text()).toContain('Taki sam jak zamieszkania')
    expect(selectByName(w, 'country').text()).toContain('Polska')
    expect(w.get('[data-testid="personal-data-current"]').text()).toBe(
      'ul. Leśna 12/4, 30-001 Kraków',
    )
    expect(w.get('[data-testid="erp-form-section-aside"]').text()).toBe('opcjonalnie')
    expect(
      w.findAll('[data-testid="erp-process-step"]').map((step) =>
        step
          .findAll('p')
          .map((p) => p.text())
          .join(' '),
      ),
    ).toEqual([
      'Ty — złożenie wniosku po kliknięciu „Złóż wniosek”',
      'Dział kadr — weryfikacja zmiany ok. 3 dni',
    ])
    expect(w.get('[data-testid="erp-info-card"]').text()).toContain(
      'Po akceptacji dane zaktualizują się automatycznie w zakładce „Moje dane”.',
    )
  })

  it('rodzaj zmiany przełącza pola „Nowe dane”, obecne dane i wymagalność dokumentu', async () => {
    const { wrapper: w } = await mountForm()

    await chooseKind(w, 'last-name')
    expect(labels(w).slice(3)).toEqual(['Nowe nazwisko *'])
    expect(w.get('[data-testid="personal-data-current"]').text()).toBe('Kowalski')
    expect(w.get('[data-testid="erp-form-section-aside"]').text()).toBe('wymagane')
    const hint = w.get('[data-testid="erp-form-hint"]')
    expect(hint.text()).toContain('odpis aktu małżeństwa')
    // Strefa uploadu: nazwa = ukryta etykieta pola + „Wybierz pliki”, podpowiedź powiązana.
    const pick = w.get('[data-testid="erp-file-pick"]')
    const nameParts = pick
      .attributes('aria-labelledby')!
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent?.replace(/\s+/g, ' ').trim())
    expect(nameParts).toEqual(['Dokument potwierdzający *', 'Wybierz pliki'])
    expect(pick.attributes('aria-describedby')).toContain(hint.attributes('id'))
    expect(pick.attributes('aria-required')).toBe('true')

    await chooseKind(w, 'bank-account')
    expect(labels(w).slice(3)).toEqual(['Nowy numer rachunku *'])
    expect(w.get('[data-testid="personal-data-current"]').text()).toBe(
      'PL61 1090 •••• •••• •••• 1234',
    )
    expect(w.get('[data-testid="erp-form-section-aside"]').text()).toBe('opcjonalnie')

    await chooseKind(w, 'correspondence-address')
    expect(labels(w).slice(3)).toEqual([
      'Ulica i numer domu / lokalu *',
      'Kod pocztowy *',
      'Miejscowość *',
      'Kraj *',
    ])
    expect(w.get('[data-testid="personal-data-current"]').text()).toBe(
      'Taki sam jak adres zamieszkania',
    )

    // Adres zamieszkania + „Inny adres” do korespondencji – druga grupa pól.
    await chooseKind(w, 'residential-address')
    expect(w.find('[data-testid="personal-data-correspondence"]').exists()).toBe(false)
    selectByName(w, 'correspondenceMode').vm.$emit('update:modelValue', 'other')
    await flushPromises()
    expect(w.get('[data-testid="personal-data-correspondence"] legend').text()).toBe(
      'Nowy adres do korespondencji',
    )
  })

  it('kod pocztowy formatowany NN-NNN w trakcie wpisywania', async () => {
    const { wrapper: w } = await mountForm()
    const postal = w.get<HTMLInputElement>('input[name="postalCode"]')
    await postal.setValue('31234')
    expect(postal.element.value).toBe('31-234')
    await postal.setValue('31-2a')
    expect(postal.element.value).toBe('31-2')
  })

  it('pusty formularz: błędy wymaganych pól, aria i fokus na pierwszym błędzie', async () => {
    const submitSpy = vi.spyOn(erpRequestFormsApi, 'submit')
    const { wrapper: w } = await mountForm()

    await w.get('[data-testid="erp-request-form"]').trigger('submit')
    await vi.waitFor(() => expect(errorOf(w, 'Data obowiązywania')?.exists()).toBe(true))

    expect(errorOf(w, 'Data obowiązywania')?.text()).toBe('Podaj datę obowiązywania zmiany')
    expect(errorOf(w, 'Ulica')?.text()).toBe('Podaj ulicę i numer domu')
    expect(errorOf(w, 'Kod pocztowy')?.text()).toBe('Podaj kod pocztowy')
    expect(errorOf(w, 'Miejscowość')?.text()).toBe('Podaj miejscowość')
    expect(errorOf(w, 'Kraj')?.exists()).toBe(false)

    const date = w.get('input[name="effectiveDate"]')
    expect(date.attributes('aria-invalid')).toBe('true')
    expect(document.getElementById(date.attributes('aria-describedby')!)?.textContent).toContain(
      'Podaj datę obowiązywania zmiany',
    )
    await vi.waitFor(() => expect(document.activeElement).toBe(date.element))
    expect(submitSpy).not.toHaveBeenCalled()
  })

  it('nazwisko bez dokumentu: błąd przy strefie uploadu, po dodaniu pliku – wysyłka z plikiem', async () => {
    const submitSpy = vi.spyOn(erpRequestFormsApi, 'submit')
    const { wrapper: w, router } = await mountForm()
    await chooseKind(w, 'last-name')
    await w.get('input[name="effectiveDate"]').setValue('2026-12-01')
    await w.get('input[name="lastName"]').setValue('Nowak')

    await w.get('[data-testid="erp-request-form"]').trigger('submit')
    const pick = () => w.get('[data-testid="erp-file-pick"]')
    await vi.waitFor(() => expect(pick().attributes('aria-invalid')).toBe('true'))
    const errorId = pick().attributes('aria-describedby')!.split(' ').at(-1)!
    expect(document.getElementById(errorId)?.textContent).toContain(
      'Dołącz dokument potwierdzający zmianę',
    )
    expect(submitSpy).not.toHaveBeenCalled()

    const file = new File(['%PDF-1.4'], 'odpis-aktu.pdf', { type: 'application/pdf' })
    w.findComponent(ErpFileDropzone).vm.$emit('update:modelValue', [file])
    await flushPromises()
    await w.get('[data-testid="erp-request-form"]').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-requests'))

    expect(submitSpy.mock.calls[0]![0]).toEqual({
      type: 'personal-data',
      values: {
        changeKind: 'last-name',
        effectiveDate: '2026-12-01',
        newData: { kind: 'last-name', lastName: 'Nowak' },
      },
      files: [file],
    })
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringMatching(/^Złożono wniosek KAD-2026-\d{5}\.$/),
    )
  })

  it('złożenie adresu z Figmy: dane wysyłki, toast i przejście do listy Wniosków', async () => {
    const submitSpy = vi.spyOn(erpRequestFormsApi, 'submit')
    const { wrapper: w, router } = await mountForm()
    await fillFigmaAddress(w)

    await w.get('[data-testid="erp-request-form"]').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-requests'))

    expect(submitSpy).toHaveBeenCalledWith({
      type: 'personal-data',
      values: {
        changeKind: 'residential-address',
        effectiveDate: '2026-12-01',
        newData: {
          kind: 'residential-address',
          address: {
            street: 'ul. Słoneczna 8/15',
            postalCode: '31-234',
            city: 'Kraków',
            country: 'PL',
          },
          correspondenceAddress: null,
        },
      },
      files: [],
    })
    expect(document.querySelector('[data-testid="erp-form-leave-dialog"]')).toBeNull()
  })

  it('wersja robocza: zapis bez walidacji, toast, zostajemy', async () => {
    const draftSpy = vi.spyOn(erpRequestFormsApi, 'saveDraft')
    const { wrapper: w, router } = await mountForm()
    await w.get('input[name="city"]').setValue('Kraków')

    await w.get('[data-testid="erp-form-draft"]').trigger('click')
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Zapisano wersję roboczą.'))

    expect(draftSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'personal-data',
        values: expect.objectContaining({ city: 'Kraków', street: '' }),
        files: [],
      }),
    )
    expect(draftSpy.mock.calls[0]![0].values).not.toHaveProperty('documents')
    expect(router.currentRoute.value.name).toBe('erp-request-form')
    expect(w.find('[data-testid="erp-form-error"]').exists()).toBe(false)

    await w.get('[data-testid="erp-form-cancel"]').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-request-new'))
  })

  it('„Anuluj” ze zmianami: dialog – „Porzuć zmiany” wraca do katalogu', async () => {
    const { wrapper: w, router } = await mountForm()
    await w.get('input[name="street"]').setValue('ul. Słoneczna 8/15')

    await w.get('[data-testid="erp-form-cancel"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('erp-request-form')
    const dialog = () => document.querySelector('[data-testid="erp-form-leave-dialog"]')
    expect(dialog()?.textContent).toContain('Porzucić zmiany?')

    document.querySelector<HTMLElement>('[data-testid="erp-form-leave-confirm"]')!.click()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-request-new'))
  })

  it('błąd danych formularza – stan błędu z ponowieniem', async () => {
    vi.spyOn(personalDataFormContextSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    wrapper = (await mountRequestForm('personal-data', '[data-testid="erp-error"]')).wrapper
    expect(wrapper.get('[data-testid="erp-form-submit"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="erp-error"] button').trigger('click')
    await vi.waitFor(() =>
      expect(wrapper!.find('[data-testid="personal-data-current"]').exists()).toBe(true),
    )
  })
})
