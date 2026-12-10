import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { erpRequestCatalogQueryKey } from '@/features/erp-portal/request-catalog'
import { requestCatalogDataSchema } from '@/features/erp-portal/request-catalog/schemas'
import { createTestRouter } from '@/test/router'
import ErpRequestNewView from '@/views/ErpRequestNewView.vue'

let wrapper: ReturnType<typeof mount> | undefined

async function mountView(path = '/erp-portal/requests/new') {
  const router = await createTestRouter(path)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  wrapper = mount(ErpRequestNewView, {
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
    attachTo: document.body,
  })
  return { wrapper, router, queryClient }
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

type W = ReturnType<typeof mount>
const groupHeadings = (w: W) =>
  w.findAll('[data-testid="request-catalog-group"]').map((group) => {
    const count = group.get('[data-testid="request-catalog-group-count"]').text()
    return [group.get('h2').text().replace(count, '').trim(), count.replace(/\D/g, '')]
  })
const cardTitles = (w: W) =>
  w.findAll('[data-testid="request-type-card"]').map((card) => card.get('[id$="-title"]').text())
const chip = (w: W, label: string) =>
  w.findAll('[data-testid="request-catalog-filter"]').find((item) => item.text() === label)!

describe('ErpRequestNewView', () => {
  it('pokazuje nagłówek z okruszkiem, pasek filtrów i grupy z Figmy', async () => {
    const { wrapper: w } = await mountView()
    expect(w.find('[data-testid="erp-request-new-loading"]').exists()).toBe(true)
    await flushPromises()

    expect(w.get('h1').text()).toBe('Nowy wniosek')
    expect(w.text()).toContain('Wybierz rodzaj wniosku lub formularza, który chcesz wypełnić.')
    expect(w.find('[data-testid="erp-page-action"]').exists()).toBe(false)
    const back = w.get('[data-testid="erp-page-back"]')
    expect(back.text()).toBe('‹ Wnioski')
    expect(back.attributes('href')).toBe('/erp-portal/requests')

    expect(w.get('input[type="search"]').attributes('placeholder')).toBe(
      'Szukaj wniosku lub formularza…',
    )
    const chips = w.findAll('[data-testid="request-catalog-filter"]')
    expect(chips.map((item) => item.text())).toEqual([
      'Wszystkie',
      'Urlopy',
      'Kadry',
      'BHP',
      'IdeaBox',
    ])
    expect(chips.map((item) => item.attributes('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
      'false',
      'false',
    ])

    expect(groupHeadings(w)).toEqual([
      ['Urlopy i nieobecności', '3'],
      ['Dane osobowe i informacje kadrowe', '4'],
      ['BHP i IdeaBox', '2'],
    ])
    expect(cardTitles(w)).toEqual([
      'Wniosek urlopowy',
      'Urlop na żądanie',
      'Urlop okolicznościowy',
      'Zmiana danych osobowych',
      'Powiadomienie osoby bliskiej',
      'Rejestracja członka rodziny',
      'Zaświadczenia',
      'Alert BHP',
      'IdeaBox',
    ])
  })

  it('karta to jeden link do formularza z nazwą = tytuł', async () => {
    const { wrapper: w } = await mountView()
    await flushPromises()

    const cards = w.findAll('[data-testid="request-type-card"]')
    expect(cards.map((card) => card.attributes('href'))).toEqual([
      '/erp-portal/requests/new/leave',
      '/erp-portal/requests/new/on-demand-leave',
      '/erp-portal/requests/new/special-leave',
      '/erp-portal/requests/new/personal-data',
      '/erp-portal/requests/new/emergency-contact',
      '/erp-portal/requests/new/family-member',
      '/erp-portal/requests/new/certificate',
      '/erp-portal/requests/new/bhp-alert',
      '/erp-portal/requests/new/ideabox',
    ])
    const first = cards[0]!
    expect(first.element.tagName).toBe('A')
    expect(first.findAll('a')).toHaveLength(0)
    const titleId = first.attributes('aria-labelledby')!
    expect(document.getElementById(titleId)?.textContent?.trim()).toBe('Wniosek urlopowy')
    const described = first
      .attributes('aria-describedby')!
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent?.trim())
    expect(described).toEqual([
      'Urlop wypoczynkowy, bezpłatny lub na opiekę nad dzieckiem.',
      'Akceptacja: przełożony · ok. 1 dzień',
    ])
    expect(first.get('[data-testid="erp-icon-tile"]').attributes('data-tone')).toBe('blue')
    expect(
      cards.map((card) => card.get('[data-testid="erp-icon-tile"]').attributes('data-tone')),
    ).toEqual(['blue', 'blue', 'blue', 'violet', 'violet', 'violet', 'violet', 'amber', 'green'])
  })

  it('chip filtruje grupy i zapisuje kategorię w adresie', async () => {
    const { wrapper: w, router } = await mountView()
    await flushPromises()

    await chip(w, 'Kadry').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.category).toBe('hr')
    expect(chip(w, 'Kadry').attributes('aria-pressed')).toBe('true')
    expect(groupHeadings(w)).toEqual([['Dane osobowe i informacje kadrowe', '4']])

    await chip(w, 'Wszystkie').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({})
    expect(groupHeadings(w)).toHaveLength(3)
  })

  it('odczytuje chip z adresu (nieznana wartość → Wszystkie)', async () => {
    const { wrapper: w } = await mountView('/erp-portal/requests/new?category=bhp')
    await flushPromises()
    expect(cardTitles(w)).toEqual(['Alert BHP'])
    w.unmount()

    const { wrapper: other } = await mountView('/erp-portal/requests/new?category=xyz')
    await flushPromises()
    expect(cardTitles(other)).toHaveLength(9)
  })

  it('wyszukiwanie łączy się z chipem, liczniki liczą widoczne karty', async () => {
    const { wrapper: w } = await mountView()
    await flushPromises()

    await w.get('input[type="search"]').setValue('dziecka')
    expect(groupHeadings(w)).toEqual([
      ['Urlopy i nieobecności', '1'],
      ['Dane osobowe i informacje kadrowe', '1'],
    ])

    await chip(w, 'Urlopy').trigger('click')
    await flushPromises()
    expect(cardTitles(w)).toEqual(['Urlop okolicznościowy'])
  })

  it('stan pusty z „Wyczyść filtry” przywraca cały katalog', async () => {
    const { wrapper: w, router } = await mountView('/erp-portal/requests/new?category=bhp')
    await flushPromises()

    await w.get('input[type="search"]').setValue('urlop')
    const empty = w.get('[data-testid="request-catalog-empty"]')
    expect(empty.text()).toContain('Brak wniosków spełniających kryteria.')
    expect(w.findAll('[data-testid="request-catalog-group"]')).toHaveLength(0)

    await empty.get('button').trigger('click')
    await flushPromises()
    expect((w.get('input[type="search"]').element as HTMLInputElement).value).toBe('')
    expect(router.currentRoute.value.query).toEqual({})
    expect(cardTitles(w)).toHaveLength(9)
  })

  it('błąd wczytania pokazuje komunikat z ponowieniem', async () => {
    vi.spyOn(requestCatalogDataSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    const { wrapper: w } = await mountView()
    await flushPromises()

    expect(w.get('h1').text()).toBe('Nowy wniosek')
    expect(w.get('[role="alert"]').text()).toContain('Nie udało się wczytać rodzajów wniosków.')

    await w.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(w.find('[role="alert"]').exists()).toBe(false)
    expect(cardTitles(w)).toHaveLength(9)
  })

  it('pusty katalog – komunikat bez przycisku czyszczenia', async () => {
    vi.spyOn(requestCatalogDataSchema, 'parse').mockReturnValueOnce({ items: [] })
    const { wrapper: w } = await mountView()
    await flushPromises()

    const empty = w.get('[data-testid="request-catalog-empty"]')
    expect(empty.text()).toContain('Brak dostępnych rodzajów wniosków.')
    expect(empty.find('button').exists()).toBe(false)
  })

  it('chip zachowuje inne parametry; „Wszystkie” zawsze czyści kategorię', async () => {
    const { wrapper: w, router } = await mountView('/erp-portal/requests/new?foo=1')
    await flushPromises()

    await chip(w, 'BHP').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ foo: '1', category: 'bhp' })

    await chip(w, 'Wszystkie').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ foo: '1' })
  })

  it('nieznany `?category=` jest usuwany z adresu przy wejściu (inne parametry zostają)', async () => {
    const { wrapper: w, router } = await mountView('/erp-portal/requests/new?category=xyz&foo=1')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ foo: '1' })
    expect(chip(w, 'Wszystkie').attributes('aria-pressed')).toBe('true')
    expect(cardTitles(w)).toHaveLength(9)
  })

  it('same spacje w wyszukiwarce nie zawężają katalogu', async () => {
    const { wrapper: w } = await mountView()
    await flushPromises()
    await w.get('input[type="search"]').setValue('   \u00a0 ')
    expect(cardTitles(w)).toHaveLength(9)
    expect(w.find('[data-testid="request-catalog-empty"]').exists()).toBe(false)
  })

  it('„Wyczyść filtry” przenosi fokus do wyszukiwarki', async () => {
    const { wrapper: w } = await mountView()
    await flushPromises()
    const input = w.get('input[type="search"]')
    await input.setValue('xyz')
    await w.get('[data-testid="request-catalog-empty"] button').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(input.element)
  })

  it('komunikat o liczbie wyników aktualizuje się z opóźnieniem ~300 ms', async () => {
    const { wrapper: w } = await mountView()
    await flushPromises()
    const live = () => w.get('[data-testid="request-catalog-live"]')
    expect(live().attributes('aria-live')).toBe('polite')
    expect(live().text()).toBe('9 rodzajów wniosków')

    await w.get('input[type="search"]').setValue('żądanie')
    expect(cardTitles(w)).toEqual(['Urlop na żądanie'])
    expect(live().text()).toBe('9 rodzajów wniosków')
    await new Promise((resolve) => setTimeout(resolve, 350))
    expect(live().text()).toBe('1 rodzaj wniosku')
  })

  it('błąd odświeżenia przy istniejących danych nie chowa katalogu', async () => {
    const { wrapper: w, queryClient } = await mountView()
    await flushPromises()
    vi.spyOn(requestCatalogDataSchema, 'parse').mockImplementation(() => {
      throw new Error('boom')
    })
    await queryClient.refetchQueries({ queryKey: erpRequestCatalogQueryKey })
    await flushPromises()
    expect(queryClient.getQueryState(erpRequestCatalogQueryKey)?.status).toBe('error')
    expect(w.find('[role="alert"]').exists()).toBe(false)
    expect(cardTitles(w)).toHaveLength(9)
  })
})
