import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { profileDataSchema } from '@/features/erp-portal/profile/schemas'
import { createTestRouter } from '@/test/router'
import ErpProfileView from '@/views/ErpProfileView.vue'

let wrapper: ReturnType<typeof mount> | undefined

async function mountView() {
  const router = await createTestRouter('/erp-portal/profile')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  wrapper = mount(ErpProfileView, {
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

const fieldPairs = (w: ReturnType<typeof mount>, testId: string) =>
  section(w, testId)
    .findAll('dl > div')
    .map((el) => [el.get('dt').text(), el.get('dd').text()])

describe('ErpProfileView', () => {
  it('pokazuje nagłówek, dane osobowe i kadrowe jako listy opisów', async () => {
    const wrapper = await mountView()
    expect(wrapper.get('h1').text()).toBe('Moje dane')
    expect(wrapper.text()).toContain('Twoje dane osobowe i kadrowe')
    expect(wrapper.find('[data-testid="erp-profile-loading"]').exists()).toBe(true)
    await flushPromises()

    expect(wrapper.findAll('h2').map((el) => el.text())).toEqual([
      'Dane osobowe',
      'Dane kadrowe',
      'Kontakt awaryjny',
      'Członkowie rodziny',
    ])

    const personal = fieldPairs(wrapper, 'erp-profile-personal')
    expect(personal).toHaveLength(9)
    expect(personal).toContainEqual(['PESEL', '880314•••••'])
    expect(personal).toContainEqual(['Rachunek bankowy', 'PL61 1090 •••• •••• •••• 1234'])
    expect(personal).toContainEqual(['Adres e-mail', 'jan.kowalski@fluxis.pl'])

    const employment = fieldPairs(wrapper, 'erp-profile-employment')
    expect(employment).toHaveLength(9)
    expect(employment).toContainEqual(['Rodzaj umowy', 'Umowa o pracę, czas nieokreślony'])
    expect(employment).toContainEqual(['Dni urlopu rocznie', '26 dni'])
  })

  it('pokazuje kontakt awaryjny i członków rodziny', async () => {
    const wrapper = await mountView()
    await flushPromises()

    const emergency = section(wrapper, 'erp-profile-emergency')
    expect(emergency.findAll('[data-testid="erp-list-item"]')).toHaveLength(1)
    expect(emergency.text()).toContain('małżonek · +48 601 222 333')
    const badge = emergency.get('[data-testid="erp-status-badge"]')
    expect(badge.text()).toBe('Aktualny')
    expect(badge.attributes('data-tone')).toBe('green')

    const family = section(wrapper, 'erp-profile-family')
    expect(family.findAll('[data-testid="erp-list-item"]').map((el) => el.text())).toEqual([
      'Ewa Kowalskamałżonek · w ubezpieczeniu',
      'Zuzanna Kowalskadziecko · 8 lat · w ubezpieczeniu',
    ])
  })

  it('akcje zmian prowadzą do wniosków (formularze – TODO)', async () => {
    const wrapper = await mountView()
    await flushPromises()

    expect(
      wrapper
        .findAll('[data-testid="erp-section-action"]')
        .map((el) => [el.text(), el.attributes('href')]),
    ).toEqual([
      ['Zmień dane →', '/erp-portal/requests/new?type=personal-data'],
      ['Zmień →', '/erp-portal/requests/new?type=emergency-contact'],
      ['Dodaj →', '/erp-portal/requests/new?type=family-member'],
    ])
    const action = wrapper.get('[data-testid="erp-page-action"]')
    expect(action.text()).toBe('Zmień dane')
    expect(action.attributes('href')).toBe('/erp-portal/requests/new?type=personal-data')
  })

  it('puste sekcje pokazują komunikaty', async () => {
    const data = profileDataSchema.parse(
      (await import('@/features/erp-portal/profile/mocks/profile.json')).default,
    )
    vi.spyOn(profileDataSchema, 'parse').mockReturnValueOnce({
      ...data,
      emergencyContact: null,
      familyMembers: [],
    })
    const wrapper = await mountView()
    await flushPromises()

    expect(section(wrapper, 'erp-profile-emergency').text()).toContain(
      'Nie podano kontaktu awaryjnego.',
    )
    expect(section(wrapper, 'erp-profile-emergency').text()).toContain('Dodaj →')
    expect(section(wrapper, 'erp-profile-family').text()).toContain(
      'Nie zgłoszono członków rodziny.',
    )
  })

  it('błąd wczytania pokazuje komunikat z ponowieniem', async () => {
    const parse = vi.spyOn(profileDataSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    const wrapper = await mountView()
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('Nie udało się wczytać Twoich danych.')
    expect(wrapper.find('dl').exists()).toBe(false)

    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(parse).toHaveBeenCalledTimes(2)
    expect(wrapper.findAll('dl')).toHaveLength(2)
  })
})
