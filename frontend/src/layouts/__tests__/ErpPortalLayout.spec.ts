import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import ErpPortalLayout from '@/layouts/ErpPortalLayout.vue'
import { createTestRouter } from '@/test/router'

// Layout jest montowany bez App.vue, więc po wylogowaniu jego RouterView renderuje ekran
// logowania – lekki zamiennik zamiast formularza wymagającego TanStack Query.
vi.mock('@/views/LoginView.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({ name: 'LoginViewStub', render: () => h('h1', 'Logowanie') }),
  }
})

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

async function mountLayout(path = '/erp-portal') {
  const router = await createTestRouter(path)
  // Widoki zakładek (np. Pulpit) pobierają dane przez TanStack Query.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  wrapper = mount(ErpPortalLayout, {
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

describe('ErpPortalLayout', () => {
  it('renderuje nagłówek portalu i widok trasy, bez sidebara EOD', async () => {
    const { wrapper } = await mountLayout()

    expect(wrapper.find('[data-slot="sidebar"]').exists()).toBe(false)
    expect(wrapper.find('nav[aria-label="Portal ERP"]').exists()).toBe(true)
    expect(wrapper.get('h1').text()).toBe('Dzień dobry, Jan')
    expect(wrapper.get('a[aria-current="page"]').attributes('href')).toBe('/erp-portal/dashboard')
  })

  it('przekazuje dane zalogowanego użytkownika i licznik wniosków', async () => {
    const { wrapper } = await mountLayout()

    expect(wrapper.get('button[aria-label="Menu użytkownika: Jan Kowalski"]').text()).toContain(
      'Jan Kowalski',
    )
    expect(wrapper.get('[data-testid="erp-tab-badge"]').text()).toBe('2')
  })

  it('Wyloguj przenosi na ekran logowania', async () => {
    const { wrapper, router } = await mountLayout()

    await wrapper
      .get('button[aria-label="Menu użytkownika: Jan Kowalski"]')
      .trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(document.body.textContent).toContain('jan.kowalski@fluxis.pl')
    const items = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    items.find((item) => item.textContent?.trim() === 'Wyloguj')!.click()
    // Widok logowania ładuje się leniwie – czekamy na zakończenie nawigacji.
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('login'))
  })
})
