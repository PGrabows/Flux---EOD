import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'

import { ErpPortalHeader } from '@/features/erp-portal'
import type { ErpNavCounters } from '../types'
import { createTestRouter } from '@/test/router'

const user = { displayName: 'Jan Kowalski', roleLabel: 'Administrator', email: 'jan@fluxis.pl' }
const allPermissions = [
  'erp:dashboard:view',
  'erp:leave:view',
  'erp:work-hours:view',
  'erp:settings:manage',
]

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

async function mountHeader(
  path = '/erp-portal/dashboard',
  permissions = allPermissions,
  counters: ErpNavCounters = { requests: 2 },
) {
  const router = await createTestRouter(path, () => ({ flags: { budgets: true }, permissions }))
  wrapper = mount(ErpPortalHeader, {
    props: { user, permissions, counters },
    global: { plugins: [router] },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

const tabs = (w: ReturnType<typeof mount>) => w.get('nav[aria-label="Portal ERP"]').findAll('a')
const activeTabs = (w: ReturnType<typeof mount>) => w.findAll('nav a[aria-current="page"]')

describe('ErpPortalHeader', () => {
  it('renderuje zakładki w kolejności z Figmy', async () => {
    const { wrapper } = await mountHeader()

    expect(tabs(wrapper).map((a) => a.attributes('href'))).toEqual([
      '/erp-portal/dashboard',
      '/erp-portal/requests',
      '/erp-portal/absences',
      '/erp-portal/work-time',
      '/erp-portal/payroll',
      '/erp-portal/profile',
    ])
    expect(tabs(wrapper)[0]!.text()).toBe('Pulpit')
  })

  it('oznacza aktywną zakładkę wg bieżącej trasy (aria-current)', async () => {
    const { wrapper, router } = await mountHeader('/erp-portal/requests')

    expect(activeTabs(wrapper).map((a) => a.attributes('href'))).toEqual(['/erp-portal/requests'])
    expect(activeTabs(wrapper)[0]!.classes()).toContain('text-eod-primary-text')

    await router.push('/erp-portal/work-time')
    await flushPromises()
    expect(activeTabs(wrapper).map((a) => a.attributes('href'))).toEqual(['/erp-portal/work-time'])
  })

  it('katalog i formularz wniosku podświetlają zakładkę Wnioski', async () => {
    const { wrapper, router } = await mountHeader('/erp-portal/requests/new')
    expect(activeTabs(wrapper).map((a) => a.attributes('href'))).toEqual(['/erp-portal/requests'])

    await router.push('/erp-portal/requests/new/leave')
    await flushPromises()
    expect(activeTabs(wrapper).map((a) => a.attributes('href'))).toEqual(['/erp-portal/requests'])
  })

  it('na Ustawieniach i Pomocy żadna zakładka nie jest aktywna (stan None)', async () => {
    const { wrapper, router } = await mountHeader('/erp-portal/settings')
    expect(activeTabs(wrapper)).toHaveLength(0)

    await router.push('/erp-portal/help')
    await flushPromises()
    expect(activeTabs(wrapper)).toHaveLength(0)
  })

  it('pokazuje licznik przy Wnioskach w stylu zależnym od aktywności', async () => {
    const { wrapper, router } = await mountHeader()
    const badge = () =>
      wrapper.get('[data-testid="erp-tab-erp-requests"] [data-testid="erp-tab-badge"]')

    expect(wrapper.findAll('[data-testid="erp-tab-badge"]')).toHaveLength(1)
    expect(badge().text()).toBe('2')
    expect(badge().classes()).toContain('bg-eod-border')
    expect(wrapper.get('[data-testid="erp-tab-erp-requests"] .sr-only').text()).toBe(
      ', oczekujące: 2',
    )

    await router.push('/erp-portal/requests')
    await flushPromises()
    expect(badge().classes()).toContain('bg-eod-tab-count-active')
  })

  it('ukrywa zakładki bez wymaganego uprawnienia', async () => {
    const { wrapper } = await mountHeader('/erp-portal/requests', [])

    expect(tabs(wrapper).map((a) => a.attributes('href'))).toEqual([
      '/erp-portal/requests',
      '/erp-portal/payroll',
      '/erp-portal/profile',
    ])
  })

  it('marka prowadzi do wejścia portalu, a przycisk powrotu do Fluxis EOD', async () => {
    const { wrapper } = await mountHeader()
    const links = wrapper.findAll('header > div a')

    expect(links[0]!.attributes('href')).toBe('/erp-portal')
    expect(links[0]!.text()).toContain('FLUXIS ERP')
    const back = links.find((a) => a.text().includes('Fluxis EOD'))
    expect(back?.attributes('href')).toBe('/dashboard')
  })

  it('wyzwalacz menu pokazuje inicjały, nazwę i rolę', async () => {
    const { wrapper } = await mountHeader()
    const trigger = wrapper.get('button[aria-label="Menu użytkownika: Jan Kowalski"]')

    expect(trigger.text()).toContain('JK')
    expect(trigger.text()).toContain('Jan Kowalski')
    expect(trigger.text()).toContain('Administrator')
  })

  it('aktywność zakładki nie zależy od wielkości liter w adresie', async () => {
    const { wrapper, router } = await mountHeader('/ERP-PORTAL/PROFILE')

    expect(router.currentRoute.value.name).toBe('erp-profile')
    expect(activeTabs(wrapper).map((a) => a.attributes('href'))).toEqual(['/erp-portal/profile'])
  })

  it('na not-found portalu żadna zakładka nie jest aktywna', async () => {
    const { wrapper, router } = await mountHeader('/erp-portal/dashboard-xyz')

    expect(router.currentRoute.value.name).toBe('erp-not-found')
    expect(activeTabs(wrapper)).toHaveLength(0)
  })

  it.each([0, -3])('ukrywa licznik o wartości %i', async (requests) => {
    const { wrapper } = await mountHeader('/erp-portal/dashboard', allPermissions, { requests })

    expect(wrapper.find('[data-testid="erp-tab-badge"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="erp-tab-erp-requests"]').text()).toBe('Wnioski')
  })

  it('licznik powyżej 99 pokazuje „99+”, a czytnikom pełną wartość', async () => {
    const { wrapper } = await mountHeader('/erp-portal/dashboard', allPermissions, {
      requests: 150,
    })

    expect(wrapper.get('[data-testid="erp-tab-badge"]').text()).toBe('99+')
    expect(wrapper.get('[data-testid="erp-tab-erp-requests"] .sr-only').text()).toBe(
      ', oczekujące: 150',
    )
  })

  it('bez erp:settings:manage menu nie zawiera „Ustawienia”', async () => {
    const { wrapper } = await mountHeader(
      '/erp-portal/requests',
      allPermissions.filter((p) => p !== 'erp:settings:manage'),
    )
    await wrapper
      .get('button[aria-label="Menu użytkownika: Jan Kowalski"]')
      .trigger('keydown', { key: 'Enter' })
    await flushPromises()

    const items = Array.from(document.body.querySelectorAll('[role="menuitem"]'))
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      'Pomoc i dokumentacja',
      'Wyloguj',
    ])
  })
})
