import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'

import { ERP_REQUEST_FORMS } from '@/features/erp-portal/request-forms'
import { createTestRouter } from '@/test/router'
import ErpRequestFormView from '@/views/ErpRequestFormView.vue'

let wrapper: ReturnType<typeof mount> | undefined

async function mountView(path: string) {
  const router = await createTestRouter(path)
  wrapper = mount(ErpRequestFormView, { global: { plugins: [router] } })
  await flushPromises()
  return wrapper
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.restoreAllMocks()
  delete ERP_REQUEST_FORMS.certificate.component
})

describe('ErpRequestFormView', () => {
  it('h1 = nazwa formularza, okruszek do katalogu, stan „wkrótce” bez komponentu', async () => {
    const w = await mountView('/erp-portal/requests/new/leave')

    expect(w.get('h1').text()).toBe('Wniosek urlopowy')
    const back = w.get('[data-testid="erp-page-back"]')
    expect(back.text()).toBe('‹ Nowy wniosek')
    expect(back.attributes('href')).toBe('/erp-portal/requests/new')
    expect(w.get('[data-testid="erp-request-form-unavailable"]').text()).toBe(
      'Formularz będzie dostępny wkrótce.',
    )
  })

  it.each([
    ['work-time-correction', 'Korekta czasu pracy'],
    ['certificate', 'Zaświadczenie'],
    ['bhp-alert', 'Alert BHP'],
  ])('/requests/new/%s → „%s”', async (type, label) => {
    const w = await mountView(`/erp-portal/requests/new/${type}`)
    expect(w.get('h1').text()).toBe(label)
  })

  it('ładuje komponent formularza leniwie i przekazuje zwalidowany wariant', async () => {
    const Form = defineComponent({
      props: { type: { type: String, required: true }, variant: { type: String, default: null } },
      setup: (props) => () =>
        h('form', { 'data-testid': 'form' }, `${props.type}:${props.variant}`),
    })
    const loader = vi.fn(async () => Form)
    ERP_REQUEST_FORMS.certificate.component = loader

    const w = await mountView('/erp-portal/requests/new/certificate?variant=salary')
    expect(loader).toHaveBeenCalledTimes(1)
    expect(w.get('[data-testid="form"]').text()).toBe('certificate:salary')
    expect(w.find('[data-testid="erp-request-form-unavailable"]').exists()).toBe(false)
    w.unmount()

    const other = await mountView('/erp-portal/requests/new/certificate?variant=bonus')
    expect(other.get('[data-testid="form"]').text()).toBe('certificate:null')
  })
})
