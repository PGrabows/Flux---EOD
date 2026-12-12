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
import { bhpAlertFormContextSchema } from '../schemas'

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

type Wrapper = ErpFormWrapper

/** Formularz przez layout portalu (RouterView) – guardy trasy działają. */
async function mountForm() {
  const mounted = await mountRequestForm('bhp-alert', '[data-testid="bhp-reaction-times"]')
  wrapper = mounted.wrapper
  return mounted
}

const priorityRadio = (w: Wrapper, label: string) => w.get(`input[aria-label="${label}"]`)

async function fillValidForm(w: Wrapper) {
  selectByName(w, 'eventType').vm.$emit('update:modelValue', 'hazard')
  await w
    .get('textarea[name="description"]')
    .setValue('Śliska podłoga przy wejściu do hali B po opadach.')
  selectByName(w, 'area').vm.$emit('update:modelValue', 'hall-b')
  await w.get('input[name="location"]').setValue('wejście główne, przy stanowisku 12')
  await w.get('input[name="date"]').setValue('2026-11-12')
  await w.get('input[name="time"]').setValue('07:45')
  selectByName(w, 'ongoing').vm.$emit('update:modelValue', 'yes')
  await priorityRadio(w, 'Wysoki').setValue()
  selectByName(w, 'injured').vm.$emit('update:modelValue', 'no')
  await flushPromises()
}

describe('BhpAlertRequestForm', () => {
  it('renderuje treść z Figmy: nagłówek, sekcje, priorytety, panel boczny', async () => {
    const { wrapper: w } = await mountForm()

    expect(w.get('h1').text()).toBe('Alert BHP')
    expect(w.text()).toContain(
      'Zgłoś zagrożenie lub zdarzenie w miejscu pracy. Pola oznaczone * są obowiązkowe.',
    )
    expect(w.get('[data-testid="erp-form-actions"]').text()).toMatch(
      /Anuluj\s*Zapisz wersję roboczą\s*Wyślij alert/,
    )
    expect(w.findAll('form h2').map((h) => h.text().trim())).toEqual([
      'Co i gdzie',
      'Kiedy zauważono',
      'Priorytet',
      'Osoby',
      'Zdjęcia i dokumenty',
      'Zagrożenie życia lub zdrowia?',
      'Po zgłoszeniu',
      'Czas reakcji wg priorytetu',
    ])
    expect(w.findAll('label[for]').map((label) => label.text().replace(/\s+/g, ' '))).toEqual([
      'Rodzaj zdarzenia *',
      'Opis zdarzenia *',
      'Budynek / obszar *',
      'Dokładne miejsce · opcjonalnie',
      'Data *',
      'Godzina *',
      'Czy zagrożenie nadal występuje *',
      'Kto brał udział lub był świadkiem *',
      'Czy ktoś został poszkodowany *',
    ])
    const optionTexts = w.findAll('[data-testid="bhp-priority-option"]').map((o) =>
      o
        .findAll('span')
        .map((span) => span.text())
        .filter(Boolean)
        .slice(-2)
        .join(' '),
    )
    expect(optionTexts).toEqual([
      'Niski uwaga, brak bezpośredniego zagrożenia',
      'Średni ryzyko drobnego urazu lub szkody',
      'Wysoki realne ryzyko urazu, wymaga szybkiej reakcji',
      'Krytyczny bezpośrednie zagrożenie zdrowia lub życia',
    ])
    expect(w.get('[data-testid="bhp-priority-group"]').attributes('role')).toBe('radiogroup')
    // Zgłaszający od razu na liście osób, bez „×”.
    const chips = w.findAll('[data-testid="erp-form-chip"]')
    expect(chips.map((chip) => chip.text())).toEqual(['Jan Kowalski (zgłaszający)'])
    expect(chips[0]!.find('button').exists()).toBe(false)

    const card = w.get('[data-testid="bhp-emergency-card"]')
    expect(card.findAll('a').map((a) => [a.text(), a.attributes('href')])).toEqual([
      ['112', 'tel:112'],
      ['wew. 120', 'tel:120'],
    ])
    expect(card.attributes('data-emphasized')).toBe('false')
    expect(
      w.findAll('[data-testid="erp-process-step"]').map((step) =>
        step
          .findAll('p')
          .map((p) => p.text())
          .join(' '),
      ),
    ).toEqual([
      'Ty — zgłoszenie alertu po kliknięciu „Wyślij alert”',
      'Inspektor BHP — powiadomienie natychmiast',
      'Działania naprawcze odpowiedzialny i termin wg priorytetu',
    ])
    expect(w.findAll('[data-testid="bhp-reaction-time"]').map((row) => row.text())).toEqual([
      'Niski do 14 dni',
      'Średni do 5 dni',
      'Wysoki do 24 godzin',
      'Krytyczny natychmiast',
    ])
    expect(w.find('[data-testid="bhp-reaction-time"][data-selected="true"]').exists()).toBe(false)
  })

  it('wybór priorytetu: karta zaznaczona, wiersz czasu reakcji podświetlony', async () => {
    const { wrapper: w } = await mountForm()
    await priorityRadio(w, 'Wysoki').setValue()

    expect(w.get('[data-testid="bhp-priority-option"][data-selected="true"]').text()).toContain(
      'Wysoki',
    )
    const selected = w.get('[data-testid="bhp-reaction-time"][data-selected="true"]')
    expect(selected.text()).toContain('Wysoki')
    expect(selected.text()).toContain('(wybrany priorytet)')
    expect(selected.text()).toContain('do 24 godzin')
    // Natywne radia w jednej grupie (ta sama nazwa) – nawigacja strzałkami przeglądarki.
    const names = new Set(w.findAll('input[type="radio"]').map((r) => r.attributes('name')))
    expect(names.size).toBe(1)
  })

  it('„jak poważne jest zdarzenie?” rozwija opis priorytetów (aria-expanded)', async () => {
    const { wrapper: w } = await mountForm()
    const toggle = w.get('[data-testid="bhp-priority-guide-toggle"]')
    const guide = w.get('[data-testid="bhp-priority-guide"]')

    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(toggle.attributes('aria-controls')).toBe(guide.attributes('id'))
    expect(guide.isVisible()).toBe(false)

    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(guide.isVisible()).toBe(true)
    expect(guide.text()).toContain('Krytyczny')
    expect(guide.text()).toContain('Reakcja: natychmiast')
  })

  it('priorytet „Krytyczny” lub poszkodowani – wyróżniony komunikat 112', async () => {
    const { wrapper: w } = await mountForm()
    const notices = () => w.findAll('[data-testid="bhp-emergency-notice"]')
    const card = () => w.get('[data-testid="bhp-emergency-card"]')

    await priorityRadio(w, 'Krytyczny').setValue()
    expect(notices()).toHaveLength(1)
    expect(notices()[0]!.find('a[href="tel:112"]').exists()).toBe(true)
    expect(card().attributes('data-emphasized')).toBe('true')

    selectByName(w, 'injured').vm.$emit('update:modelValue', 'yes')
    await flushPromises()
    expect(notices()).toHaveLength(2)

    await priorityRadio(w, 'Niski').setValue()
    selectByName(w, 'injured').vm.$emit('update:modelValue', 'no')
    await flushPromises()
    expect(notices()).toHaveLength(0)
    expect(card().attributes('data-emphasized')).toBe('false')
  })

  it('pusty formularz: błędy wymaganych pól, aria i fokus na pierwszym błędzie', async () => {
    const submitSpy = vi.spyOn(erpRequestFormsApi, 'submit')
    const { wrapper: w } = await mountForm()

    await w.get('[data-testid="erp-request-form"]').trigger('submit')
    await vi.waitFor(() => expect(errorOf(w, 'Opis zdarzenia')?.exists()).toBe(true))

    expect(errorOf(w, 'Rodzaj zdarzenia')?.text()).toBe('Wybierz rodzaj zdarzenia')
    expect(errorOf(w, 'Opis zdarzenia')?.text()).toBe('Opisz zdarzenie')
    expect(errorOf(w, 'Budynek / obszar')?.text()).toBe('Wybierz budynek lub obszar')
    expect(errorOf(w, 'Dokładne miejsce')?.exists()).toBe(false)
    expect(errorOf(w, 'Data')?.text()).toBe('Podaj datę zdarzenia')
    expect(errorOf(w, 'Godzina')?.text()).toBe('Podaj godzinę zdarzenia')
    expect(errorOf(w, 'Czy ktoś został poszkodowany')?.text()).toBe(
      'Wybierz, czy ktoś został poszkodowany',
    )
    expect(errorOf(w, 'Kto brał udział')?.exists()).toBe(false)

    const priorityError = w.get('[data-testid="bhp-priority-error"]')
    expect(priorityError.text()).toBe('Wybierz priorytet')
    const radio = priorityRadio(w, 'Niski')
    expect(radio.attributes('aria-invalid')).toBe('true')
    expect(radio.attributes('aria-describedby')).toContain(priorityError.attributes('id'))

    // Pierwsze błędne pole w kolejności DOM – lista „Rodzaj zdarzenia”.
    const first = w.get('[data-testid="erp-form-select"][name="eventType"]')
    await vi.waitFor(() => expect(document.activeElement).toBe(first.element))
    expect(submitSpy).not.toHaveBeenCalled()
  })

  it('data/godzina w przyszłości względem „teraz” serwera (asOf 12 lis 2026, 14:30)', async () => {
    const { wrapper: w } = await mountForm()
    // Zakres pickera: rok wstecz – dziś serwera.
    expect(w.get('input[name="date"]').attributes('min')).toBe('2025-11-12')
    expect(w.get('input[name="date"]').attributes('max')).toBe('2026-11-12')
    // Chipy osób: nazwa pola w atrybucie, nazwa przycisku = etykieta pola + „Dodaj osobę”.
    const add = w.get('[data-testid="erp-form-chips-add"]')
    expect(add.attributes('name')).toBe('people')
    expect(
      add
        .attributes('aria-labelledby')!
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent?.replace(/\s+/g, ' ').trim()),
    ).toEqual(['Kto brał udział lub był świadkiem *', 'Dodaj osobę'])
    await fillValidForm(w)

    await w.get('input[name="date"]').setValue('2026-11-13')
    await w.get('input[name="date"]').trigger('blur')
    await vi.waitFor(() =>
      expect(errorOf(w, 'Data')?.text()).toBe('Data zdarzenia nie może być w przyszłości'),
    )

    await w.get('input[name="date"]').setValue('2026-11-12')
    await w.get('input[name="time"]').setValue('15:10')
    await w.get('input[name="time"]').trigger('blur')
    await vi.waitFor(() =>
      expect(errorOf(w, 'Godzina')?.text()).toBe('Godzina zdarzenia nie może być w przyszłości'),
    )
    expect(errorOf(w, 'Data')?.exists()).toBe(false)

    // Zmiana daty na wczoraj odświeża błąd godziny.
    await w.get('input[name="date"]').setValue('2026-11-11')
    await vi.waitFor(() => expect(errorOf(w, 'Godzina')?.exists()).toBe(false))
  })

  it('wysłanie: mutacja z danymi alertu, toast i przejście do listy Wniosków', async () => {
    const submitSpy = vi.spyOn(erpRequestFormsApi, 'submit')
    const { wrapper: w, router } = await mountForm()
    await fillValidForm(w)

    await w.get('[data-testid="erp-request-form"]').trigger('submit')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-requests'))

    expect(submitSpy).toHaveBeenCalledTimes(1)
    expect(submitSpy.mock.calls[0]![0]).toEqual({
      type: 'bhp-alert',
      values: {
        eventType: 'hazard',
        description: 'Śliska podłoga przy wejściu do hali B po opadach.',
        area: 'hall-b',
        location: 'wejście główne, przy stanowisku 12',
        date: '2026-11-12',
        time: '07:45',
        ongoing: 'yes',
        priority: 'high',
        people: ['emp-00482'],
        injured: 'no',
        observedAt: '2026-11-12T07:45:00',
      },
      files: [],
    })
    expect(toast.success).toHaveBeenCalledWith(
      expect.stringMatching(/^Wysłano alert BHP-2026-\d{5}\.$/),
    )
    expect(document.querySelector('[data-testid="erp-form-leave-dialog"]')).toBeNull()
  })

  it('wersja robocza: zapis bez walidacji, toast, zostajemy; potem „Anuluj” bez pytania', async () => {
    const draftSpy = vi.spyOn(erpRequestFormsApi, 'saveDraft')
    const { wrapper: w, router } = await mountForm()
    await w.get('textarea[name="description"]').setValue('Szkic')

    await w.get('[data-testid="erp-form-draft"]').trigger('click')
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Zapisano wersję roboczą.'))

    expect(draftSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'bhp-alert',
        draftId: null,
        values: expect.objectContaining({ description: 'Szkic', priority: '' }),
        files: [],
      }),
    )
    expect(router.currentRoute.value.name).toBe('erp-request-form')
    expect(w.find('[data-testid="erp-form-error"]').exists()).toBe(false)

    await w.get('[data-testid="erp-form-cancel"]').trigger('click')
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-request-new'))
  })

  it('„Anuluj” ze zmianami: dialog – „Porzuć zmiany” wraca do katalogu', async () => {
    const { wrapper: w, router } = await mountForm()
    await priorityRadio(w, 'Średni').setValue()

    await w.get('[data-testid="erp-form-cancel"]').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('erp-request-form')
    const dialog = () => document.querySelector('[data-testid="erp-form-leave-dialog"]')
    expect(dialog()?.textContent).toContain('Porzucić zmiany?')

    document.querySelector<HTMLElement>('[data-testid="erp-form-leave-confirm"]')!.click()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-request-new'))
  })

  it('błąd danych formularza – stan błędu z ponowieniem', async () => {
    vi.spyOn(bhpAlertFormContextSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    wrapper = (await mountRequestForm('bhp-alert', '[data-testid="erp-error"]')).wrapper
    expect(wrapper.get('[data-testid="erp-form-submit"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="erp-error"] button').trigger('click')
    await vi.waitFor(() =>
      expect(wrapper!.find('[data-testid="bhp-reaction-times"]').exists()).toBe(true),
    )
  })
})
