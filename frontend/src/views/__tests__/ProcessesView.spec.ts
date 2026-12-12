import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { processListSchema } from '@/features/processes/schemas'
import { NBSP } from '@/lib/format'
import { createTestRouter } from '@/test/router'
import ProcessesView from '@/views/ProcessesView.vue'

const text = (value: string) => value.replaceAll(NBSP, ' ').replace(/\s+/g, ' ').trim()

let wrapper: ReturnType<typeof mount> | undefined

async function mountView(path = '/processes') {
  const router = await createTestRouter(path)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  wrapper = mount(ProcessesView, {
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
  })
  return { wrapper, router }
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.restoreAllMocks()
})

const items = (w: ReturnType<typeof mount>) => w.findAll('[data-testid="process-list-item"]')
const texts = (w: ReturnType<typeof mount>, testId: string) =>
  w.findAll(`[data-testid="${testId}"]`).map((el) => text(el.text()))
/** Tekst wiersza z odstępami między węzłami tekstowymi (bloki nie mają spacji w DOM). */
function rowText(element: Element): string {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const parts: string[] = []
  while (walker.nextNode()) parts.push(text(walker.currentNode.textContent ?? ''))
  return parts.filter(Boolean).join(' ')
}
const rows = (w: ReturnType<typeof mount>, testId: string) =>
  w.findAll(`[data-testid="${testId}"]`).map((el) => rowText(el.element))

describe('ProcessesView', () => {
  it('pokazuje listę procesów i domyślnie szczegóły faktury kosztowej', async () => {
    const { wrapper } = await mountView()
    expect(wrapper.find('[data-testid="processes-loading"]').exists()).toBe(true)
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Procesy')
    const itemLabels = items(wrapper).map((el) =>
      el
        .findAll('span')
        .map((span) => text(span.text()))
        .join(' '),
    )
    expect(itemLabels).toEqual([
      'Faktura kosztowa 6 etapów · 14 w obiegu',
      'Umowa 5 etapów · 6 w obiegu',
      'Aneks do umowy 4 etapy · 2 w obiegu',
      'Dokument wewnętrzny 3 etapy · 3 w obiegu',
      'Protokół odbioru 3 etapy · 1 w obiegu',
    ])
    expect(wrapper.get('[aria-current="page"]').text()).toContain('Faktura kosztowa')

    const details = text(wrapper.get('[data-testid="process-details"]').text())
    expect(wrapper.get('h2').text()).toBe('Proces akceptacji: Faktura kosztowa')
    expect(details).toContain('Dotyczy: Faktura kosztowa, faktura korygująca')
    expect(details).toContain('Wersja 3.2')
    expect(details).toContain('Właściciel: Dział księgowości')
    expect(details).toContain('Zmieniono 2 paź 2026')
    expect(details).toContain('6 etapów — dokument przechodzi je po kolei')

    expect(details).toContain('Wg kwoty brutto')

    expect(rows(wrapper, 'process-step')).toEqual([
      '1 Etap 1: Rejestracja Pracownik rejestrujący — Bez terminu',
      '2 Etap 2: Opisanie Odbiorca w firmie do 2 dni',
      '3 Etap 3: Akceptacja HoD Kierownik działu do 2 dni',
      '4 Etap 4: Akceptacja dyrektora Dyrektor Warunek: kwota brutto > 10 000 PLN do 3 dni',
      '5 Etap 5: Akceptacja księgowości Dział księgowości do 2 dni',
      '6 Etap 6: Realizacja Dział realizujący do 5 dni',
    ])
    // Warunek tylko przy etapie 4.
    expect(
      wrapper.findAll('[data-testid="process-step"]').map((el) => el.text().includes('Warunek')),
    ).toEqual([false, false, false, true, false, false])
    expect(texts(wrapper, 'process-condition')).toEqual([
      'Wymagane pola: rodzaj, numer dokumentu, kontrahenci, wartości netto, VAT i brutto, termin płatności.',
      'Przypisany budżet — przekroczenie wymaga uzasadnienia i dodatkowej akceptacji.',
      'Numer zamówienia PO obowiązkowy dla faktur powyżej 5 000 PLN netto.',
      'Załącznik z oryginałem faktury (PDF) jest obowiązkowy.',
      'Dekretacja musi być wykonana przed akceptacją księgowości.',
    ])
    expect(rows(wrapper, 'process-threshold')).toEqual([
      'do 5 000 PLN HoD, księgowość',
      '5 000 – 10 000 PLN HoD, księgowość',
      'powyżej 10 000 PLN HoD, dyrektor, księgowość',
      'powyżej 50 000 PLN + Zarząd',
    ])
  })

  it('wybór procesu z listy podmienia szczegóły i zapisuje go w adresie', async () => {
    const { wrapper, router } = await mountView()
    await flushPromises()

    await items(wrapper)[1]!.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.query.process).toBe('contract')
    expect(wrapper.get('[aria-current="page"]').text()).toContain('Umowa')
    expect(items(wrapper)[0]!.attributes('aria-current')).toBeUndefined()
    expect(wrapper.get('h2').text()).toBe('Proces akceptacji: Umowa')

    const details = text(wrapper.get('[data-testid="process-details"]').text())
    expect(details).toContain('Dotyczy: Umowa o świadczenie usług, umowa najmu, umowa ramowa')
    expect(details).toContain('Wersja 2.1')
    expect(details).toContain('Właściciel: Dział prawny')
    expect(details).toContain('Zmieniono 14 wrz 2026')
    expect(details).toContain('5 etapów — dokument przechodzi je po kolei')
    expect(details).toContain('Wg wartości umowy')

    expect(rows(wrapper, 'process-step')).toEqual([
      '1 Etap 1: Rejestracja Pracownik rejestrujący — Bez terminu',
      '2 Etap 2: Opisanie Osoba odpowiedzialna za umowę do 2 dni',
      '3 Etap 3: Akceptacja prawna Dział prawny do 5 dni',
      '4 Etap 4: Akceptacja dyrektora Dyrektor Warunek: wartość > 20 000 PLN do 3 dni',
      '5 Etap 5: Podpisanie i realizacja Dział realizujący do 5 dni',
    ])
    expect(texts(wrapper, 'process-condition')).toEqual([
      'Wymagane pola: rodzaj, strony umowy z numerem NIP, okres obowiązywania, wartość.',
      'Projekt umowy (PDF lub DOCX) w załączeniu jest obowiązkowy.',
      'Umowy o wartości powyżej 100 000 PLN wymagają akceptacji Zarządu.',
      'Zmiany treści po akceptacji prawnej wymagają ponownej akceptacji.',
      'Podpisana wersja trafia do rejestru umów po zakończeniu procesu.',
    ])
    expect(rows(wrapper, 'process-threshold')).toEqual([
      'do 20 000 PLN Dział prawny, HoD',
      '20 000 – 100 000 PLN Dział prawny, HoD, dyrektor',
      'powyżej 100 000 PLN + Zarząd',
    ])
  })

  it('wybór procesu zachowuje pozostałe parametry zapytania', async () => {
    const { wrapper, router } = await mountView('/processes?process=contract&foo=bar')
    await flushPromises()

    expect(items(wrapper)[2]!.attributes('href')).toContain('foo=bar')
    await items(wrapper)[2]!.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({ process: 'contract-annex', foo: 'bar' })
    expect(wrapper.get('h2').text()).toBe('Proces akceptacji: Aneks do umowy')
  })

  it('otwiera proces z ?process=', async () => {
    const { wrapper, router } = await mountView('/processes?process=acceptance-protocol')
    await flushPromises()
    expect(wrapper.get('h2').text()).toBe('Proces akceptacji: Protokół odbioru')
    expect(router.currentRoute.value.query.process).toBe('acceptance-protocol')
  })

  it.each([
    ['/processes?process=nie-ma&foo=bar', 'nieznany'],
    ['/processes?process=contract&process=nie-ma&foo=bar', 'powtórzony (tablica)'],
  ])('normalizuje %s w adresie do procesu domyślnego (%s)', async (path) => {
    const { wrapper, router } = await mountView(path)
    await flushPromises()
    expect(wrapper.get('h2').text()).toBe('Proces akceptacji: Faktura kosztowa')
    expect(router.currentRoute.value.query).toEqual({ process: 'cost-invoice', foo: 'bar' })
  })

  it('przy błędzie pokazuje komunikat i pozwala ponowić', async () => {
    vi.spyOn(processListSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    const { wrapper } = await mountView()
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('Nie udało się wczytać procesów.')
    const retry = wrapper.findAll('button').find((b) => b.text() === 'Spróbuj ponownie')
    await retry!.trigger('click')
    await flushPromises()

    expect(items(wrapper)).toHaveLength(5)
  })

  it('bez procesów pokazuje stan pusty', async () => {
    vi.spyOn(processListSchema, 'parse').mockReturnValueOnce({ processes: [] })
    const { wrapper } = await mountView()
    await flushPromises()

    expect(wrapper.find('[data-testid="processes-empty"]').exists()).toBe(true)
    expect(items(wrapper)).toHaveLength(0)
  })
})
