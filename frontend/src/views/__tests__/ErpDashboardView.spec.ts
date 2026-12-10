import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useCurrentUser } from '@/features/auth'
import { fetchErpDashboard } from '@/features/erp-portal/dashboard'
import { dashboardDataSchema } from '@/features/erp-portal/dashboard/schemas'
import { createTestRouter } from '@/test/router'
import ErpDashboardView from '@/views/ErpDashboardView.vue'

/** Uprawnienia odebrane w teście ukrywania linków (domyślnie – pełny mock użytkownika). */
const revoked = vi.hoisted(() => ({ permissions: [] as string[] }))
vi.mock('@/features/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/auth')>()
  const { computed } = await import('vue')
  return {
    ...actual,
    useCurrentUser: () => {
      const { user } = actual.useCurrentUser()
      return {
        user: computed(() => ({
          ...user.value,
          permissions: user.value.permissions.filter((p) => !revoked.permissions.includes(p)),
        })),
      }
    },
  }
})

let wrapper: ReturnType<typeof mount> | undefined

async function mountView() {
  const router = await createTestRouter('/erp-portal/dashboard')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  wrapper = mount(ErpDashboardView, {
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
  })
  return wrapper
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.restoreAllMocks()
  revoked.permissions = []
})

const section = (w: ReturnType<typeof mount>, testId: string) => w.get(`[data-testid="${testId}"]`)

describe('ErpDashboardView', () => {
  it('wita użytkownika, pokazuje datę z danych, KPI i widżety', async () => {
    const wrapper = await mountView()
    expect(wrapper.find('[data-testid="erp-dashboard-loading"]').exists()).toBe(true)
    await flushPromises()

    expect(wrapper.get('h1').text()).toBe('Dzień dobry, Jan')
    expect(wrapper.text()).toContain(
      'Czwartek, 12 listopada 2026 · Najnowsze informacje z Twojego konta.',
    )
    expect(wrapper.findAll('[data-testid="erp-kpi-value"]').map((el) => el.text())).toEqual([
      '14 dni',
      '62 h 30 min',
      '6 120,00 PLN',
      '2',
    ])
    expect(wrapper.findAll('h2').map((el) => el.text())).toEqual([
      'Ostatnie wnioski',
      'Nadchodzące nieobecności',
      'Czas pracy – ten tydzień',
      'Aktualności i alerty',
    ])

    const requests = section(wrapper, 'erp-dashboard-requests')
    expect(requests.findAll('[data-testid="erp-list-item"]')).toHaveLength(3)
    expect(
      requests.findAll('[data-testid="erp-status-badge"]').map((el) => el.attributes('data-tone')),
    ).toEqual(['amber', 'green', 'amber'])
    expect(section(wrapper, 'erp-dashboard-absences').text()).toContain('Ustawowy')
    expect(section(wrapper, 'erp-dashboard-news').text()).toContain('wczoraj · HR')
    expect(wrapper.get('[data-testid="erp-work-week-total"]').text()).toBe('21 h 30 min')
    expect(wrapper.get('[aria-current="date"]').text()).toContain('Cz')
  })

  it('linki prowadzą do zakładek portalu', async () => {
    const wrapper = await mountView()
    await flushPromises()

    const hrefs = wrapper
      .findAll('[data-testid="erp-section-action"]')
      .map((el) => [el.text(), el.attributes('href')])
    expect(hrefs).toEqual([
      ['Zobacz wszystkie →', '/erp-portal/requests'],
      ['Kalendarz →', '/erp-portal/absences'],
      ['Szczegóły →', '/erp-portal/work-time'],
    ])
    const action = wrapper.get('[data-testid="erp-page-action"]')
    expect(action.text()).toBe('Nowy wniosek')
    expect(action.attributes('href')).toBe('/erp-portal/requests/new?type=generic')
  })

  it('ukrywa linki do zakładek bez dostępu (Nieobecności, Czas pracy)', async () => {
    revoked.permissions = ['erp:leave:view', 'erp:work-hours:view']
    expect(useCurrentUser().user.value.permissions).not.toContain('erp:leave:view')
    const wrapper = await mountView()
    await flushPromises()

    expect(
      wrapper.findAll('[data-testid="erp-section-action"]').map((el) => el.attributes('href')),
    ).toEqual(['/erp-portal/requests'])
    expect(section(wrapper, 'erp-dashboard-absences').text()).toContain('Urlop wypoczynkowy')
    expect(section(wrapper, 'erp-work-week').find('a').exists()).toBe(false)
  })

  it('puste listy pokazują komunikaty', async () => {
    const data = await fetchErpDashboard()
    vi.spyOn(dashboardDataSchema, 'parse').mockReturnValueOnce({
      ...data,
      recentRequests: [],
      upcomingAbsences: [],
      news: [],
    })
    const wrapper = await mountView()
    await flushPromises()

    expect(wrapper.findAll('[data-testid="erp-empty"]').map((el) => el.text())).toEqual([
      'Nie masz jeszcze żadnych wniosków.',
      'Brak zaplanowanych nieobecności.',
      'Brak nowych aktualności.',
    ])
  })

  it('przy błędzie pokazuje komunikat i pozwala ponowić', async () => {
    vi.spyOn(dashboardDataSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    const wrapper = await mountView()
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('Nie udało się wczytać pulpitu.')
    // Nagłówek strony zostaje (bez daty – brak danych).
    expect(wrapper.get('h1').text()).toBe('Dzień dobry, Jan')
    const retry = wrapper.findAll('button').find((b) => b.text() === 'Spróbuj ponownie')
    await retry!.trigger('click')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="erp-kpi"]')).toHaveLength(4)
  })
})
