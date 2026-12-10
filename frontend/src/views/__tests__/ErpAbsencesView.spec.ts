import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import rawAbsences from '@/features/erp-portal/absences/mocks/absences.json'
import { absencesDataSchema } from '@/features/erp-portal/absences/schemas'
import { createTestRouter } from '@/test/router'
import ErpAbsencesView from '@/views/ErpAbsencesView.vue'

let wrapper: ReturnType<typeof mount> | undefined

async function mountView() {
  const router = await createTestRouter('/erp-portal/absences')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  wrapper = mount(ErpAbsencesView, {
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
  })
  return wrapper
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.restoreAllMocks()
})

const section = (w: ReturnType<typeof mount>, testId: string) => w.get(`[data-testid="${testId}"]`)

describe('ErpAbsencesView', () => {
  it('pokazuje nagłówek, KPI, kalendarz, plany, dni wolne i historię (Figma)', async () => {
    const wrapper = await mountView()
    expect(wrapper.find('[data-testid="erp-absences-loading"]').exists()).toBe(true)
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Nieobecności')
    expect(wrapper.text()).toContain('Saldo urlopów, zaplanowane nieobecności i historia.')
    expect(wrapper.findAll('[data-testid="erp-kpi-value"]').map((el) => el.text())).toEqual([
      '14 dni',
      '12 dni',
      '1 z 4 dni',
      '5 dni',
    ])
    expect(wrapper.findAll('h2').map((el) => el.text())).toEqual([
      'Grudzień 2026',
      'Historia nieobecności 2026',
      'Zaplanowane nieobecności',
      'Najbliższe dni wolne',
    ])

    const planned = section(wrapper, 'erp-absences-planned')
    expect(planned.text()).toContain('3–9 gru 2026 · 5 dni roboczych')
    expect(planned.get('[data-testid="erp-status-badge"]').attributes('data-tone')).toBe('amber')

    const holidays = section(wrapper, 'erp-absences-holidays')
    expect(holidays.findAll('[data-testid="erp-list-item"]').map((el) => el.text())).toEqual([
      'Wigiliaczwartek, 24 gru 2026',
      'Boże Narodzenie25–26 gru 2026',
      'Nowy Rokpiątek, 1 sty 2027',
    ])

    const history = section(wrapper, 'erp-absences-history')
    expect(history.findAll('[data-testid="erp-list-item"]')).toHaveLength(3)
    expect(
      history.findAll('[data-testid="erp-status-badge"]').map((el) => el.attributes('data-tone')),
    ).toEqual(['green', 'green', 'green'])
    expect(history.text()).toContain('6 paź 2026 · 1 dzień')
  })

  it('kalendarz jest tabelą z nazwami dni i opisami dla czytników ekranu', async () => {
    const wrapper = await mountView()
    await flushPromises()

    const calendar = section(wrapper, 'erp-absences-calendar')
    expect(calendar.get('table').attributes('aria-label')).toBe(
      'Kalendarz nieobecności – Grudzień 2026',
    )
    const headers = calendar.findAll('th[scope="col"]')
    expect(headers.map((th) => th.text())).toEqual(['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'])
    expect(headers[0]!.get('abbr').attributes('title')).toBe('poniedziałek')

    const days = calendar.findAll('[data-testid="erp-calendar-day"]')
    expect(days).toHaveLength(35)
    expect(days.filter((d) => d.attributes('data-kind') === 'leave-pending')).toHaveLength(5)
    expect(days.filter((d) => d.attributes('data-kind') === 'holiday')).toHaveLength(3)
    expect(days.filter((d) => d.attributes('data-outside') !== undefined)).toHaveLength(4)
    expect(days[3]!.text()).toContain(
      'czwartek, 3 grudnia 2026 – Urlop wypoczynkowy (do akceptacji)',
    )
    expect(calendar.findAll('li').map((li) => li.text())).toEqual([
      'Urlop (do akceptacji)',
      'Dzień wolny / święto',
    ])
  })

  it('nawigacja ‹ › zmienia miesiąc', async () => {
    const wrapper = await mountView()
    await flushPromises()

    const prev = wrapper.get('[data-testid="erp-calendar-prev"]')
    expect(prev.attributes('aria-label')).toBe('Poprzedni miesiąc: Listopad 2026')
    await prev.trigger('click')
    const calendar = section(wrapper, 'erp-absences-calendar')
    expect(calendar.get('h2').text()).toBe('Listopad 2026')
    expect(calendar.get('[aria-current="date"]').text()).toContain('12 listopada 2026')
    expect(calendar.findAll('[data-testid="erp-calendar-day"]')).toHaveLength(42)

    await wrapper.get('[data-testid="erp-calendar-next"]').trigger('click')
    await wrapper.get('[data-testid="erp-calendar-next"]').trigger('click')
    expect(calendar.get('h2').text()).toBe('Styczeń 2027')
    expect(calendar.get('[data-kind="holiday"]').text()).toContain('Nowy Rok')
  })

  it('linki prowadzą do wniosków (formularz urlopowy – TODO)', async () => {
    const wrapper = await mountView()
    await flushPromises()

    const action = wrapper.get('[data-testid="erp-page-action"]')
    expect(action.text()).toBe('Wniosek urlopowy')
    expect(action.attributes('href')).toBe('/erp-portal/requests/new?type=leave')
    const more = wrapper.get('[data-testid="erp-section-action"]')
    expect([more.text(), more.attributes('href')]).toEqual([
      'Zobacz wszystkie →',
      '/erp-portal/requests',
    ])
  })

  it('puste listy pokazują komunikaty', async () => {
    const data = absencesDataSchema.parse(rawAbsences)
    vi.spyOn(absencesDataSchema, 'parse').mockReturnValueOnce({
      ...data,
      absences: [],
      holidays: [],
    })
    const wrapper = await mountView()
    await flushPromises()

    expect(wrapper.findAll('[data-testid="erp-empty"]').map((el) => el.text())).toEqual([
      'Brak nieobecności w 2026 roku.',
      'Brak zaplanowanych nieobecności.',
      'Brak dni wolnych w najbliższym czasie.',
    ])
    // Bez zaplanowanych – kalendarz otwiera miesiąc `asOf`.
    expect(section(wrapper, 'erp-absences-calendar').get('h2').text()).toBe('Listopad 2026')
  })

  it('przy błędzie pokazuje komunikat i pozwala ponowić', async () => {
    vi.spyOn(absencesDataSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    const wrapper = await mountView()
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('Nie udało się wczytać nieobecności.')
    expect(wrapper.get('h1').text()).toBe('Nieobecności')
    const retry = wrapper.findAll('button').find((b) => b.text() === 'Spróbuj ponownie')
    await retry!.trigger('click')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="erp-kpi"]')).toHaveLength(4)
  })
})
