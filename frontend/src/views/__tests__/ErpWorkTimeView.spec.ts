import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fetchErpWorkTime } from '@/features/erp-portal/work-time'
import { workTimeDataSchema } from '@/features/erp-portal/work-time/schemas'
import * as download from '@/lib/download'
import { createTestRouter } from '@/test/router'
import ErpWorkTimeView from '@/views/ErpWorkTimeView.vue'

let wrapper: ReturnType<typeof mount> | undefined

async function mountView(path = '/erp-portal/work-time') {
  const router = await createTestRouter(path)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  wrapper = mount(ErpWorkTimeView, {
    attachTo: document.body,
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
  })
  return { wrapper, router }
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.restoreAllMocks()
})

describe('ErpWorkTimeView', () => {
  it('pokazuje KPI, ewidencję, tydzień i rozliczenie miesiąca z Figmy', async () => {
    const { wrapper } = await mountView()
    expect(wrapper.find('[data-testid="erp-work-time-loading"]').exists()).toBe(true)
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Czas pracy')
    expect(wrapper.text()).toContain('Ewidencja czasu pracy, wymiar i rozliczenie miesiąca.')
    expect(wrapper.findAll('[data-testid="erp-kpi-value"]').map((el) => el.text())).toEqual([
      '62 h 30 min',
      '97 h 30 min',
      '1 h',
      '0',
    ])
    expect(wrapper.findAll('h2').map((el) => el.text())).toEqual([
      'Ewidencja – listopad 2026',
      'Czas pracy – ten tydzień',
      'Rozliczenie miesiąca',
    ])

    const table = wrapper.get('table')
    expect(table.get('caption').text()).toBe('Ewidencja – listopad 2026')
    expect(table.findAll('thead th').map((el) => el.text())).toEqual([
      'Data',
      'Wejście',
      'Wyjście',
      'Przerwa',
      'Czas pracy',
      'Status',
    ])
    const rows = table.findAll('[data-testid="erp-work-time-row"]')
    expect(rows).toHaveLength(9)
    expect(rows[0]!.attributes('aria-current')).toBe('date')
    expect(rows[0]!.findAll('th, td').map((el) => el.text())).toEqual([
      'Cz 12 lis',
      '08:00',
      'w toku',
      '0:30',
      '6:00',
      'W toku',
    ])
    expect(rows[1]!.text()).toContain('Święto Niepodległości')
    expect(rows[8]!.text()).toContain('Zatwierdzony · +1 h')
    const tones = table
      .findAll('[data-testid="erp-status-badge"]')
      .map((el) => el.attributes('data-tone'))
    expect(tones.slice(0, 3)).toEqual(['amber', 'neutral', 'green'])
    expect(tones.at(-1)).toBe('green')

    expect(wrapper.get('[data-testid="erp-work-week-total"]').text()).toBe('21 h 30 min')
    expect(wrapper.get('[data-testid="erp-work-week"] [aria-current="date"]').text()).toContain(
      'Cz',
    )

    const month = wrapper.get('[data-testid="erp-work-time-month"]')
    expect(month.get('[data-testid="erp-work-time-month-total"]').text()).toBe('62 h 30 min')
    expect(month.findAll('dt').map((el) => el.text())).toEqual([
      'Wymiar miesiąca',
      'Nadgodziny',
      'Pozostało do wymiaru',
    ])
    expect(month.findAll('dd').map((el) => el.text())).toEqual(['160 h', '1 h', '97 h 30 min'])
    const bar = month.get('[role="progressbar"]')
    expect(bar.attributes()).toMatchObject({
      'aria-valuemin': '0',
      'aria-valuemax': '9600',
      'aria-valuenow': '3750',
      'aria-valuetext': '62 h 30 min z 160 h',
    })
    expect(month.get('[data-testid="erp-work-time-progress-fill"]').attributes('style')).toContain(
      'width: 39.1%',
    )
  })

  it('linki: korekta → wnioski, „Szczegóły” → tabela ewidencji', async () => {
    const { wrapper, router } = await mountView()
    await flushPromises()

    const action = wrapper.get('[data-testid="erp-page-action"]')
    expect(action.text()).toBe('Zgłoś korektę')
    expect(action.attributes('href')).toBe('/erp-portal/requests/new/work-time-correction')

    const details = wrapper.get('[data-testid="erp-work-week"] [data-testid="erp-section-action"]')
    expect(details.text()).toBe('Szczegóły →')
    expect(details.attributes('href')).toBe('/erp-portal/work-time#ewidencja')

    // Przewinięcie robi `scrollBehavior` routera (test w router.spec); widok tylko fokusuje.
    const timesheet = wrapper.get('[data-testid="erp-work-time-timesheet"]')
    await details.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.hash).toBe('#ewidencja')
    expect(document.activeElement).toBe(timesheet.element)
  })

  it('„Pobierz zestawienie” pobiera CSV ewidencji', async () => {
    const spy = vi.spyOn(download, 'downloadTextFile').mockImplementation(() => {})
    const { wrapper } = await mountView()
    await flushPromises()

    const button = wrapper.get(
      '[data-testid="erp-work-time-timesheet"] [data-testid="erp-section-action"]',
    )
    expect(button.element.tagName).toBe('BUTTON')
    expect(button.text()).toBe('Pobierz zestawienie →')
    await button.trigger('click')

    expect(spy).toHaveBeenCalledTimes(1)
    const [content, fileName] = spy.mock.calls[0]!
    expect(fileName).toBe('ewidencja-czasu-pracy-2026-11.csv')
    expect(content.split('\r\n')[0]).toBe('Data;Wejście;Wyjście;Przerwa;Czas pracy;Status')
  })

  it('downloadTextFile tworzy plik i zwalnia URL', () => {
    vi.useFakeTimers()
    const create = vi.fn(() => 'blob:x')
    const revoke = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    download.downloadTextFile('a;b', 'plik.csv')

    expect(create).toHaveBeenCalledWith(expect.any(Blob))
    expect(click).toHaveBeenCalledTimes(1)
    expect(document.querySelector('a[download]')).toBeNull()
    expect(revoke).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(revoke).toHaveBeenCalledWith('blob:x')
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('pusta ewidencja – komunikat, bez przycisku zestawienia', async () => {
    const data = await fetchErpWorkTime()
    vi.spyOn(workTimeDataSchema, 'parse').mockReturnValueOnce({ ...data, timesheet: [] })
    const { wrapper } = await mountView()
    await flushPromises()

    const timesheet = wrapper.get('[data-testid="erp-work-time-timesheet"]')
    expect(timesheet.get('[data-testid="erp-empty"]').text()).toBe(
      'Brak wpisów w ewidencji w tym miesiącu.',
    )
    expect(timesheet.find('[data-testid="erp-section-action"]').exists()).toBe(false)
    expect(timesheet.find('table').exists()).toBe(false)
  })

  it('przy błędzie pokazuje komunikat i pozwala ponowić', async () => {
    vi.spyOn(workTimeDataSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    const { wrapper } = await mountView()
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain(
      'Nie udało się wczytać ewidencji czasu pracy.',
    )
    expect(wrapper.get('h1').text()).toBe('Czas pracy')
    const retry = wrapper.findAll('button').find((b) => b.text() === 'Spróbuj ponownie')
    await retry!.trigger('click')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="erp-kpi"]')).toHaveLength(4)
  })
})
