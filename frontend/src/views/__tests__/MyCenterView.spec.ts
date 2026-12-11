import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { myCenterDataSchema } from '@/features/my-center/schemas'
import { createTestRouter } from '@/test/router'
import MyCenterView from '@/views/MyCenterView.vue'

let wrapper: ReturnType<typeof mount> | undefined

async function mountView() {
  const router = await createTestRouter('/my-center')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  wrapper = mount(MyCenterView, {
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
  })
  return { wrapper, router }
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.restoreAllMocks()
})

const sectionTitles = (w: ReturnType<typeof mount>) => w.findAll('h2').map((h) => h.text())

describe('MyCenterView', () => {
  it('pokazuje KPI, filtry i sekcje spraw z danych demo', async () => {
    const { wrapper } = await mountView()
    expect(wrapper.find('[data-testid="my-center-loading"]').exists()).toBe(true)
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Moje centrum')
    expect(wrapper.find('[data-testid="my-center-search"]').exists()).toBe(true)
    const kpis = wrapper.findAll('[data-testid="my-center-kpi-value"]').map((el) => el.text())
    expect(kpis).toEqual(['8', '3', '1', '1'])

    expect(sectionTitles(wrapper)).toEqual(['Pilne — termin w ciągu 2 dni', 'Pozostałe'])
    expect(
      wrapper.findAll('[data-testid="attention-section-urgent"] [data-testid="attention-item"]'),
    ).toHaveLength(3)
    expect(
      wrapper.findAll('[data-testid="attention-section-other"] [data-testid="attention-item"]'),
    ).toHaveLength(5)
  })

  it('chip filtra i wyszukiwarka zawężają listę; brak wyników pozwala wyczyścić', async () => {
    const { wrapper } = await mountView()
    await flushPromises()

    const chip = wrapper
      .findAll('[data-testid="my-center-filter"]')
      .find((el) => el.text().includes('Wzmianki'))!
    await chip.trigger('click')
    expect(wrapper.findAll('[data-testid="attention-item"]')).toHaveLength(1)
    expect(sectionTitles(wrapper)).toEqual(['Pozostałe'])

    await wrapper.get('input[type="search"]').setValue('aneks')
    expect(wrapper.find('[data-testid="my-center-no-results"]').exists()).toBe(true)
    // KPI nie zależą od filtrów.
    expect(wrapper.findAll('[data-testid="my-center-kpi-value"]')[0]!.text()).toBe('8')

    const clear = wrapper.findAll('button').find((b) => b.text() === 'Wyczyść filtry')
    await clear!.trigger('click')
    expect(wrapper.findAll('[data-testid="attention-item"]')).toHaveLength(8)
    expect((wrapper.get('input[type="search"]').element as HTMLInputElement).value).toBe('')
  })

  it('„Otwórz dokument” otwiera szczegóły dokumentu z EOD, a pozostałe – listę', async () => {
    const { wrapper, router } = await mountView()
    await flushPromises()

    const push = vi.spyOn(router, 'push')
    const open = (title: string) =>
      wrapper.get(`button[aria-label="Otwórz dokument ${title}"]`).trigger('click')

    await open('Faktura FV/10/2026/0457')
    expect(push).toHaveBeenLastCalledWith({
      name: 'document-details',
      params: { id: 'doc-00183' },
    })

    await open('Faktura FV/11/2026/0512')
    expect(push).toHaveBeenLastCalledWith({ name: 'documents' })
  })

  it('bez spraw pokazuje stan pusty bez wyszukiwarki i KPI', async () => {
    vi.spyOn(myCenterDataSchema, 'parse').mockReturnValueOnce({
      asOf: '2026-11-18T10:00:00',
      items: [],
    })
    const { wrapper } = await mountView()
    await flushPromises()

    expect(wrapper.find('[data-testid="my-center-empty"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Wszystko pod kontrolą')
    expect(wrapper.find('[data-testid="my-center-search"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="my-center-kpi-value"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Ustawienia powiadomień')
  })

  it('przy błędzie pokazuje komunikat i pozwala ponowić', async () => {
    vi.spyOn(myCenterDataSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    const { wrapper } = await mountView()
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('Nie udało się wczytać spraw.')
    const retry = wrapper.findAll('button').find((b) => b.text() === 'Spróbuj ponownie')
    await retry!.trigger('click')
    await flushPromises()

    expect(wrapper.findAll('[data-testid="attention-item"]')).toHaveLength(8)
  })
})
