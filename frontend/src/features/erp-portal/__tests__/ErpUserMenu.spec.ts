import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import ErpUserMenu from '../components/ErpUserMenu.vue'
import { erpUserMenuLinks } from '../navigation'
import { createTestRouter } from '@/test/router'

const user = { displayName: 'Jan Kowalski', roleLabel: 'Administrator', email: 'jan@fluxis.pl' }

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
})

async function openMenu(
  links = erpUserMenuLinks,
  menuUser: typeof user | Omit<typeof user, 'email'> = user,
) {
  const router = await createTestRouter('/erp-portal/requests')
  wrapper = mount(ErpUserMenu, {
    props: { user: menuUser, links },
    global: { plugins: [router] },
    // Menu renderuje się w portalu – potrzebny prawdziwy dokument.
    attachTo: document.body,
  })
  await wrapper
    .get('button[aria-label="Menu użytkownika: Jan Kowalski"]')
    .trigger('keydown', { key: 'Enter' })
  await flushPromises()
  return { wrapper, router }
}

const menu = () => document.body.querySelector<HTMLElement>('[data-testid="erp-user-menu"]')
const items = () => Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'))

describe('ErpUserMenu', () => {
  it('po otwarciu pokazuje dane użytkownika i pozycje z Figmy', async () => {
    await openMenu()

    expect(menu()?.textContent).toContain('Jan Kowalski')
    expect(menu()?.textContent).toContain('jan@fluxis.pl')
    expect(items().map((item) => item.textContent?.trim())).toEqual([
      'Ustawienia',
      'Pomoc i dokumentacja',
      'Wyloguj',
    ])
    expect(document.body.querySelectorAll('[role="separator"]')).toHaveLength(2)
  })

  it('pozycje Ustawienia i Pomoc to linki do tras portalu', async () => {
    await openMenu()
    const [settings, help] = items()

    expect(settings!.tagName).toBe('A')
    expect(settings!.getAttribute('href')).toBe('/erp-portal/settings')
    expect(help!.getAttribute('href')).toBe('/erp-portal/help')
  })

  it('kliknięcie linku nawiguje do trasy', async () => {
    const { router } = await openMenu()

    items()[1]!.click()
    // Widok docelowy ładuje się leniwie (inny chunk niż widok zakładki) – czekamy na nawigację.
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('erp-help'))
  })

  it('Wyloguj emituje logout i ma kolor destrukcyjny', async () => {
    const { wrapper } = await openMenu()
    const logout = items().at(-1)!

    expect(logout.className).toContain('text-eod-destructive-text')
    logout.click()
    await flushPromises()
    expect(wrapper.emitted('logout')).toHaveLength(1)
  })

  it('bez linków pokazuje tylko Wyloguj (bez zbędnego separatora)', async () => {
    await openMenu([])

    expect(items().map((item) => item.textContent?.trim())).toEqual(['Wyloguj'])
    expect(document.body.querySelectorAll('[role="separator"]')).toHaveLength(1)
  })

  it('bez e-maila nie renderuje drugiej linii w sekcji użytkownika', async () => {
    await openMenu(erpUserMenuLinks, { displayName: 'Jan Kowalski', roleLabel: 'Administrator' })
    const label = menu()!.querySelector('[data-slot="dropdown-menu-label"]')!

    expect(label.querySelectorAll('span')).toHaveLength(1)
    expect(label.textContent?.trim()).toBe('Jan Kowalski')
  })
})
