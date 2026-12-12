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
import ErpFormChips from '../../components/ErpFormChips.vue'
import { ideaBoxFormContextSchema } from '../schemas'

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

const TITLE = 'Automatyczne przypomnienia o zamówieniach wewnętrznych'
const DESCRIPTION =
  'Obecnie zamówienia wewnętrzne wymagają ręcznego przypominania osobom akceptującym.'

/** Formularz przez layout portalu (RouterView) – guardy trasy działają. */
async function mountForm() {
  const mounted = await mountRequestForm('ideabox', '[data-testid="erp-info-card"]')
  wrapper = mounted.wrapper
  return mounted
}

type Wrapper = ErpFormWrapper

async function fillValidForm(w: Wrapper) {
  await w.get('input[name="title"]').setValue(TITLE)
  selectByName(w, 'categoryId').vm.$emit('update:modelValue', 'processes')
  await w.get('input[name="location"]').setValue('Dział zakupów, biuro w Krakowie')
  await w.get('textarea[name="description"]').setValue(DESCRIPTION)
  w.getComponent(ErpFormChips).vm.$emit('update:modelValue', ['team-purchasing', 'team-finance'])
  selectByName(w, 'effectId').vm.$emit('update:modelValue', 'time-saving')
  await flushPromises()
}

const hintOf = (w: Wrapper, label: string) =>
  w
    .findAll('[data-testid="erp-form-field"]')
    .find((field) => field.get('label').text().startsWith(label))
    ?.find('[data-testid="erp-form-hint"]')

describe('IdeaBoxRequestForm', () => {
  it('renderuje treść z Figmy: nagłówek, akcje, sekcje, kroki oceny i „Dobrze wiedzieć”', async () => {
    const { wrapper: w } = await mountForm()

    expect(w.get('h1').text()).toBe('IdeaBox')
    expect(w.text()).toContain(
      'Podziel się pomysłem na usprawnienie pracy lub procesów. Pola oznaczone * są obowiązkowe.',
    )
    expect(w.get('[data-testid="erp-form-actions"]').text()).toMatch(
      /Anuluj\s*Zapisz wersję roboczą\s*Wyślij pomysł/,
    )
    expect(w.findAll('form h2').map((h) => h.text().trim())).toEqual([
      'Twój pomysł',
      'Wpływ zmiany',
      'Jak oceniamy pomysły',
      'Dobrze wiedzieć',
    ])
    expect(w.findAll('label').map((label) => label.text().replace(/\s+/g, ' ').trim())).toEqual([
      'Krótki tytuł *',
      'Kategoria *',
      'Miejsce wdrożenia *',
      'Opis pomysłu *',
      'Osoby i zespoły, których dotyczy zmiana *',
      'Spodziewany efekt *',
      'Autor zgłoszenia *',
    ])
    expect(selectByName(w, 'authorship').text()).toContain('Imiennie – Jan Kowalski')
    expect(w.get('[data-testid="erp-form-chips-add"]').text()).toBe('+ Dodaj osobę lub zespół')
    expect(w.get('[data-testid="ideabox-title-counter"]').text()).toContain('0/100')
    expect(
      w.findAll('[data-testid="erp-process-step"]').map((step) =>
        step
          .findAll('p')
          .map((p) => p.text())
          .join(' '),
      ),
    ).toEqual([
      'Ty — zgłoszenie pomysłu po kliknięciu „Wyślij pomysł”',
      'Koordynator IdeaBox — wstępna ocena ok. 5 dni roboczych',
      'Komisja IdeaBox — decyzja posiedzenie raz w miesiącu',
    ])
    expect(w.get('[data-testid="erp-info-card"]').text()).toContain(
      'Najlepsze pomysły są nagradzane w kwartalnym konkursie IdeaBox.',
    )
  })

  it('licznik znaków tytułu i chipy osób/zespołów (dodanie, usunięcie)', async () => {
    const { wrapper: w } = await mountForm()
    const title = w.get('input[name="title"]')
    await title.setValue('Pomysł')
    expect(w.get('[data-testid="ideabox-title-counter"]').text()).toContain('6/100')
    // Licznik jak walidacja – bez spacji na brzegach.
    await title.setValue('   Pomysł   ')
    expect(w.get('[data-testid="ideabox-title-counter"]').text()).toContain('6/100')
    expect(title.attributes('maxlength')).toBe('100')
    expect(title.attributes('aria-describedby')).toBe(hintOf(w, 'Krótki tytuł')?.attributes('id'))

    w.getComponent(ErpFormChips).vm.$emit('update:modelValue', ['team-purchasing', 'team-finance'])
    await flushPromises()
    expect(w.findAll('[data-testid="erp-form-chip"]').map((chip) => chip.text())).toEqual([
      'Dział zakupów×',
      'Finanse×',
    ])
    await w.get('button[aria-label="Usuń: Dział zakupów"]').trigger('click')
    expect(w.findAll('[data-testid="erp-form-chip"]')).toHaveLength(1)
  })

  it('pusty formularz: błędy wymaganych pól, aria i fokus na pierwszym błędzie', async () => {
    const submitSpy = vi.spyOn(erpRequestFormsApi, 'submit')
    const { wrapper: w } = await mountForm()

    await w.get('[data-testid="erp-request-form"]').trigger('submit')
    await vi.waitFor(() => expect(errorOf(w, 'Krótki tytuł')?.exists()).toBe(true))

    expect(errorOf(w, 'Krótki tytuł')?.text()).toBe('Podaj krótki tytuł pomysłu')
    expect(errorOf(w, 'Kategoria')?.text()).toBe('Wybierz kategorię')
    expect(errorOf(w, 'Miejsce wdrożenia')?.text()).toBe('Podaj miejsce wdrożenia')
    expect(errorOf(w, 'Opis pomysłu')?.text()).toBe('Opisz swój pomysł')
    expect(errorOf(w, 'Osoby i zespoły')?.text()).toBe('Dodaj co najmniej jedną osobę lub zespół')
    expect(errorOf(w, 'Spodziewany efekt')?.text()).toBe('Wybierz spodziewany efekt')
    expect(errorOf(w, 'Autor zgłoszenia')?.exists()).toBe(false)

    const title = w.get('input[name="title"]')
    expect(title.attributes('aria-invalid')).toBe('true')
    const errorId = title.attributes('aria-describedby')!.split(' ').at(-1)
    expect(document.getElementById(errorId!)?.textContent).toContain('Podaj krótki tytuł pomysłu')
    const chipsAdd = w.get('[data-testid="erp-form-chips-add"]')
    expect(chipsAdd.attributes('aria-invalid')).toBe('true')
    await vi.waitFor(() => expect(document.activeElement).toBe(title.element))
    expect(submitSpy).not.toHaveBeenCalled()
  })

  it('wysłanie imienne: dane z autorem, toast „Wysłano pomysł IDEA-…”, lista Wniosków', async () => {
    const submitSpy = vi.spyOn(erpRequestFormsApi, 'submit')
    const { wrapper: w, router } = await mountForm()
    await fillValidForm(w)

    await w.get('[data-testid="erp-request-form"]').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-requests'))

    expect(submitSpy).toHaveBeenCalledTimes(1)
    expect(submitSpy.mock.calls[0]![0]).toEqual({
      type: 'ideabox',
      values: {
        title: TITLE,
        categoryId: 'processes',
        location: 'Dział zakupów, biuro w Krakowie',
        description: DESCRIPTION,
        audienceIds: ['team-purchasing', 'team-finance'],
        effectId: 'time-saving',
        authorship: 'named',
        authorId: 'emp-00482',
      },
    })
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringMatching(/^Wysłano pomysł IDEA-2026-\d{5}\.$/),
    )
    expect(document.querySelector('[data-testid="erp-form-leave-dialog"]')).toBeNull()
  })

  it('anonimowo: podpowiedź przy polu (aria-describedby), wysyłka bez autora', async () => {
    const submitSpy = vi.spyOn(erpRequestFormsApi, 'submit')
    const { wrapper: w, router } = await mountForm()
    await fillValidForm(w)
    expect(hintOf(w, 'Autor zgłoszenia')?.exists()).toBe(false)

    selectByName(w, 'authorship').vm.$emit('update:modelValue', 'anonymous')
    await flushPromises()
    const note = hintOf(w, 'Autor zgłoszenia')!
    expect(note.text()).toBe('Koordynator i komisja nie zobaczą Twojego imienia i nazwiska.')
    expect(selectByName(w, 'authorship').vm.$attrs['aria-describedby']).toBe(note.attributes('id'))

    await w.get('[data-testid="erp-request-form"]').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-requests'))
    expect(submitSpy.mock.calls[0]![0].values).toMatchObject({
      authorship: 'anonymous',
      authorId: null,
    })
  })

  it('wersja robocza: zapis bez walidacji, toast, zostajemy; potem „Anuluj” bez pytania', async () => {
    const draftSpy = vi.spyOn(erpRequestFormsApi, 'saveDraft')
    const { wrapper: w, router } = await mountForm()
    await w.get('input[name="title"]').setValue('Szkic')

    await w.get('[data-testid="erp-form-draft"]').trigger('click')
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Zapisano wersję roboczą.'))

    expect(draftSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'ideabox',
        draftId: null,
        values: expect.objectContaining({ title: 'Szkic', description: '', authorship: 'named' }),
      }),
    )
    expect(router.currentRoute.value.name).toBe('erp-request-form')
    expect(w.find('[data-testid="erp-form-error"]').exists()).toBe(false)

    await w.get('[data-testid="erp-form-cancel"]').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-request-new'))
  })

  it('„Anuluj” ze zmianami: dialog – „Porzuć zmiany” wraca do katalogu', async () => {
    const { wrapper: w, router } = await mountForm()
    await w.get('textarea[name="description"]').setValue('Zmiana')

    await w.get('[data-testid="erp-form-cancel"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('erp-request-form')
    expect(document.querySelector('[data-testid="erp-form-leave-dialog"]')?.textContent).toContain(
      'Porzucić zmiany?',
    )

    document.querySelector<HTMLElement>('[data-testid="erp-form-leave-confirm"]')!.click()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-request-new'))
  })

  it('błąd danych formularza – stan błędu z ponowieniem', async () => {
    vi.spyOn(ideaBoxFormContextSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    wrapper = (await mountRequestForm('ideabox', '[data-testid="erp-error"]')).wrapper
    expect(wrapper.get('[data-testid="erp-form-submit"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="erp-error"] button').trigger('click')
    await vi.waitFor(() =>
      expect(wrapper!.find('[data-testid="erp-info-card"]').exists()).toBe(true),
    )
  })
})
