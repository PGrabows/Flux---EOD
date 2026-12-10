import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { requestsDataSchema } from '@/features/erp-portal/requests/schemas'
import { createTestRouter } from '@/test/router'
import ErpRequestsView from '@/views/ErpRequestsView.vue'

const toastInfo = vi.hoisted(() => vi.fn())
vi.mock('vue-sonner', () => ({ toast: { info: toastInfo } }))

let wrapper: ReturnType<typeof mount> | undefined

async function mountView() {
  const router = await createTestRouter('/erp-portal/requests')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  wrapper = mount(ErpRequestsView, {
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
    // Menu (Filtry, Sortuj) renderują się w portalu – potrzebny prawdziwy dokument.
    attachTo: document.body,
  })
  return wrapper
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  toastInfo.mockClear()
})

type W = ReturnType<typeof mount>
const rowTitles = (w: W) =>
  w.findAll('[data-testid="request-row"]').map((row) => row.find('span[title]').text())
const byTestId = (w: W, id: string) => w.get(`[data-testid="${id}"]`)

async function openMenu(w: W, testId: string) {
  await byTestId(w, testId).trigger('keydown', { key: 'Enter' })
  await flushPromises()
}
const menuItem = (role: string, text: string) =>
  Array.from(document.body.querySelectorAll<HTMLElement>(`[role="${role}"]`)).find(
    (item) => item.textContent?.trim() === text,
  )!

describe('ErpRequestsView', () => {
  it('pokazuje nagłówek, licznik i pierwszą stronę listy z Figmy', async () => {
    const w = await mountView()
    expect(w.find('[data-testid="erp-requests-loading"]').exists()).toBe(true)
    await flushPromises()

    expect(w.get('h1').text()).toBe('Wnioski')
    expect(w.text()).toContain('Składaj wnioski i formularze oraz śledź ich status')
    expect(w.get('h2').text()).toBe('Lista wniosków')
    expect(byTestId(w, 'requests-count').text()).toBe('38 wniosków')
    expect(w.get('input[type="search"]').attributes('placeholder')).toBe(
      'Szukaj po nazwie lub numerze…',
    )
    expect(byTestId(w, 'requests-sort').text()).toBe('Sortuj: Ostatnia zmiana')
    expect(
      byTestId(w, 'requests-list-header')
        .findAll('span')
        .map((el) => el.text())
        .filter(Boolean),
    ).toEqual(['Wniosek', 'Kategoria', 'Dotyczy', 'Ostatnia zmiana', 'Status'])

    expect(rowTitles(w)).toEqual([
      'Wniosek urlopowy',
      'Zmiana danych osobowych',
      'Powiadomienie osoby bliskiej',
      'Alert BHP – śliska podłoga',
      'IdeaBox – usprawnienie zamówień',
    ])
    const first = w.get('[data-testid="request-row"]')
    expect(first.text()).toContain('WNI-2026-00412')
    expect(first.text()).toContain('3–9 gru 2026')
    expect(first.text()).toContain('5 dni roboczych')
    expect(first.get('time').attributes('datetime')).toBe('2026-11-10T08:41:00')
    expect(first.get('time').text()).toBe('10 lis 2026, 08:41')
    expect(w.findAll('[data-testid="request-category"]').map((el) => el.text())).toEqual([
      'Urlop',
      'Dane osobowe',
      'Kadry',
      'BHP',
      'IdeaBox',
    ])
    expect(
      w
        .findAll('[data-testid="erp-status-badge"]')
        .map((el) => [el.text(), el.attributes('data-tone')]),
    ).toEqual([
      ['Do akceptacji', 'amber'],
      ['Zaakceptowany', 'green'],
      ['Wersja robocza', 'neutral'],
      ['W realizacji', 'amber'],
      ['Odrzucony', 'red'],
    ])

    expect(byTestId(w, 'requests-range').text()).toBe('Wyświetlanie 1–5 z 38')
    const pages = w.get('nav[aria-label="Paginacja listy wniosków"]')
    expect(pages.findAll('li').map((li) => li.text())).toEqual(['', '1', '2', '3', '…', '8', ''])
    expect(pages.get('[aria-current="page"]').text()).toBe('1')
  })

  it('paginacja przełącza strony', async () => {
    const w = await mountView()
    await flushPromises()

    await w.get('button[aria-label="Strona 8"]').trigger('click')
    expect(byTestId(w, 'requests-range').text()).toBe('Wyświetlanie 36–38 z 38')
    expect(rowTitles(w)).toHaveLength(3)
    expect(w.get('button[aria-label="Następna strona"]').attributes('disabled')).toBeDefined()

    await w.get('button[aria-label="Poprzednia strona"]').trigger('click')
    expect(byTestId(w, 'requests-range').text()).toBe('Wyświetlanie 31–35 z 38')
  })

  it('wyszukiwanie zawęża listę i pokazuje pusty stan z czyszczeniem', async () => {
    const w = await mountView()
    await flushPromises()

    await w.get('input[type="search"]').setValue('IDEA-2026')
    expect(byTestId(w, 'requests-count').text()).toBe('5 wniosków')
    expect(rowTitles(w).every((title) => title.startsWith('IdeaBox'))).toBe(true)

    await w.get('input[type="search"]').setValue('xyz')
    const empty = byTestId(w, 'requests-empty')
    expect(empty.text()).toContain('Brak wniosków spełniających kryteria.')
    await empty.get('button').trigger('click')
    expect(byTestId(w, 'requests-count').text()).toBe('38 wniosków')
  })

  it('klik w nagłówek „Ostatnia zmiana” odwraca kierunek sortowania', async () => {
    const w = await mountView()
    await flushPromises()

    const header = byTestId(w, 'requests-sort-updated')
    expect(header.attributes('aria-label')).toContain('sortowanie od najnowszych')
    await header.trigger('click')
    expect(header.attributes('aria-label')).toContain('sortowanie od najstarszych')
    expect(rowTitles(w)[0]).toBe('Wniosek urlopowy')
    expect(w.get('[data-testid="request-row"]').text()).toContain('WNI-2026-00370')
  })

  it('menu sortowania pozwala sortować po nazwie', async () => {
    const w = await mountView()
    await flushPromises()

    await openMenu(w, 'requests-sort')
    menuItem('menuitemradio', 'Nazwa – A–Z').click()
    await flushPromises()

    expect(byTestId(w, 'requests-sort').text()).toBe('Sortuj: Nazwa')
    expect(rowTitles(w)[0]).toBe('Alert BHP – brak oznakowania')
  })

  it('filtry po kategorii i statusie z licznikiem aktywnych', async () => {
    const w = await mountView()
    await flushPromises()

    await openMenu(w, 'requests-filters')
    menuItem('menuitemcheckbox', 'Urlop').click()
    await flushPromises()
    menuItem('menuitemcheckbox', 'Do akceptacji').click()
    await flushPromises()

    expect(byTestId(w, 'requests-filters-count').text()).toBe('2')
    expect(byTestId(w, 'requests-count').text()).toBe('1 wniosek')
    expect(w.get('[data-testid="request-row"]').text()).toContain('WNI-2026-00412')

    menuItem('menuitem', 'Wyczyść filtry').click()
    await flushPromises()
    expect(w.find('[data-testid="requests-filters-count"]').exists()).toBe(false)
    expect(byTestId(w, 'requests-count').text()).toBe('38 wniosków')
  })

  it('„Szczegóły” – komunikat (TODO), „Nowy wniosek” – trasa formularza', async () => {
    const w = await mountView()
    await flushPromises()

    const details = w.get('[data-testid="request-details"]')
    expect(details.text()).toBe('Szczegóły')
    expect(details.attributes('aria-label')).toBe('Szczegóły wniosku WNI-2026-00412')
    await details.trigger('click')
    expect(toastInfo).toHaveBeenLastCalledWith(
      'Szczegóły wniosku WNI-2026-00412 będą dostępne wkrótce.',
    )

    const action = w.get('[data-testid="erp-page-action"]')
    expect(action.text()).toBe('Nowy wniosek')
    expect(action.attributes('href')).toBe('/erp-portal/requests/new?type=generic')
  })

  it('bez wniosków pokazuje pusty stan', async () => {
    const data = requestsDataSchema.parse(
      (await import('@/features/erp-portal/requests/mocks/requests.json')).default,
    )
    vi.spyOn(requestsDataSchema, 'parse').mockReturnValueOnce({ ...data, requests: [] })
    const w = await mountView()
    await flushPromises()

    expect(byTestId(w, 'requests-count').text()).toBe('0 wniosków')
    expect(byTestId(w, 'erp-empty').text()).toBe('Nie masz jeszcze żadnych wniosków.')
    expect(byTestId(w, 'requests-empty').find('button').exists()).toBe(false)
  })

  it('przy błędzie pokazuje komunikat i pozwala ponowić', async () => {
    vi.spyOn(requestsDataSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    const w = await mountView()
    await flushPromises()

    expect(w.get('[role="alert"]').text()).toContain('Nie udało się wczytać wniosków.')
    expect(w.get('h1').text()).toBe('Wnioski')
    const retry = w.findAll('button').find((b) => b.text() === 'Spróbuj ponownie')
    await retry!.trigger('click')
    await flushPromises()

    expect(w.find('[role="alert"]').exists()).toBe(false)
    expect(w.findAll('[data-testid="request-row"]')).toHaveLength(5)
  })
})
