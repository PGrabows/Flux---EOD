import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'

import rawPayroll from '@/features/erp-portal/payroll/mocks/payroll.json'
import { payrollDataSchema } from '@/features/erp-portal/payroll/schemas'
import { createTestRouter } from '@/test/router'
import ErpPayrollView from '@/views/ErpPayrollView.vue'

const nb = (text: string) => text.replace(/ /g, ' ')

let wrapper: ReturnType<typeof mount> | undefined

async function mountView() {
  const router = await createTestRouter('/erp-portal/payroll')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  wrapper = mount(ErpPayrollView, {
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

describe('ErpPayrollView', () => {
  it('pokazuje nagłówek, KPI, paski, skład i dokumenty z Figmy', async () => {
    const wrapper = await mountView()
    expect(wrapper.find('[data-testid="erp-payroll-loading"]').exists()).toBe(true)
    expect(wrapper.get('h1').text()).toBe('Wynagrodzenia')
    await flushPromises()

    expect(wrapper.text()).toContain('Paski wypłat, składniki wynagrodzenia i dokumenty podatkowe.')
    expect(wrapper.findAll('[data-testid="erp-kpi-value"]').map((el) => el.text())).toEqual([
      nb('6 120,00 PLN'),
      nb('8 450,00 PLN'),
      '10 gru 2026',
      nb('61 200,00 PLN'),
    ])
    expect(wrapper.findAll('h2').map((el) => el.text())).toEqual([
      'Paski wypłat',
      'Dokumenty podatkowe',
      'Skład wynagrodzenia',
      'Potrzebujesz zaświadczenia?',
    ])

    const table = wrapper.get('[data-testid="erp-payslip-table"]')
    expect(table.findAll('thead th').map((el) => el.text())).toEqual([
      'Okres',
      'Data wypłaty',
      'Brutto',
      'Netto',
      'Uwagi',
      'Pobierz',
    ])
    const rows = table.findAll('[data-testid="erp-payslip-row"]')
    expect(rows).toHaveLength(5)
    expect(rows[0]!.findAll('th, td').map((el) => el.text())).toEqual([
      'Październik 2026',
      '10 lis 2026',
      nb('8 450,00'),
      nb('6 120,00'),
      '',
      'PDF',
    ])
    expect(rows[4]!.text()).toContain('Premia kwartalna')
    expect(rows[4]!.get('button').attributes('aria-label')).toBe(
      'Pobierz PDF: pasek wypłaty – Czerwiec 2026',
    )

    const breakdown = section(wrapper, 'erp-payroll-breakdown')
    expect(breakdown.findAll('dt').map((el) => el.text())).toEqual([
      'Wynagrodzenie zasadnicze',
      'Dodatek funkcyjny',
      'Brutto',
      'Składki ZUS (pracownik)',
      'Składka zdrowotna',
      'Zaliczka na PIT',
      'Netto do wypłaty',
    ])
    expect(breakdown.findAll('dd').map((el) => el.text())).toEqual([
      nb('7 800,00'),
      '650,00',
      nb('8 450,00 PLN'),
      nb('−1 158,50'),
      '−656,24',
      '−515,26',
      nb('6 120,00 PLN'),
    ])
    expect(
      (breakdown.get('[data-testid="erp-payroll-period"]').element as HTMLSelectElement).value,
    ).toBe('2026-10')

    const docs = section(wrapper, 'erp-payroll-tax-documents')
    expect(docs.findAll('[data-testid="erp-list-item"]').map((el) => el.text())).toEqual([
      'PIT-11 za 2025 rokudostępniono 31 sty 2026 PDF',
      'Roczne zestawienie wynagrodzeń 2025udostępniono 15 sty 2026 PDF',
    ])
  })

  it('akcje prowadzą do wniosków, PDF pokazuje komunikat (bez pobierania)', async () => {
    const info = vi.spyOn(toast, 'info').mockReturnValue(1)
    const wrapper = await mountView()
    await flushPromises()

    const action = wrapper.get('[data-testid="erp-page-action"]')
    expect(action.text()).toBe('Zaświadczenie o zarobkach')
    expect(action.attributes('href')).toBe('/erp-portal/requests/new/certificate?variant=salary')
    const certificate = wrapper.get('[data-testid="erp-payroll-certificate-action"]')
    expect(certificate.text()).toBe('Złóż wniosek')
    expect(certificate.attributes('href')).toBe(
      '/erp-portal/requests/new/certificate?variant=salary',
    )

    const pdf = wrapper.get('button[aria-label="Pobierz PDF: PIT-11 za 2025 rok"]')
    await pdf.trigger('click')
    expect(info).toHaveBeenCalledWith('Pobieranie PDF będzie dostępne wkrótce.', {
      description: 'PIT-11 za 2025 rok',
    })
  })

  it('„Wszystkie” rozwija pełną listę pasków i ją zwija', async () => {
    const wrapper = await mountView()
    await flushPromises()

    const toggle = section(wrapper, 'erp-payroll-payslips').get(
      '[data-testid="erp-payroll-toggle-payslips"]',
    )
    expect(toggle.text()).toBe('Wszystkie →')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    const region = wrapper.get(`#${toggle.attributes('aria-controls')}`)
    expect(region.attributes('role')).toBe('region')
    expect(region.attributes('tabindex')).toBe('0')
    expect(region.attributes('aria-label')).toBe('Paski wypłat (kwoty w PLN)')
    await toggle.trigger('click')

    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(toggle.text()).toBe('Pokaż mniej')
    const rows = wrapper.findAll('[data-testid="erp-payslip-row"]')
    expect(rows).toHaveLength(10)
    expect(rows[9]!.text()).toContain('Styczeń 2026')

    await toggle.trigger('click')
    expect(wrapper.findAll('[data-testid="erp-payslip-row"]')).toHaveLength(5)
  })

  it('zmiana okresu przełącza skład wynagrodzenia', async () => {
    const wrapper = await mountView()
    await flushPromises()

    const breakdown = section(wrapper, 'erp-payroll-breakdown')
    await breakdown.get('[data-testid="erp-payroll-period"]').setValue('2026-06')

    expect(breakdown.text()).toContain('Premia kwartalna')
    expect(breakdown.get('[data-testid="erp-payroll-gross"]').text()).toContain(nb('9 200,00 PLN'))
    expect(breakdown.get('[data-testid="erp-payroll-net"]').text()).toContain(nb('6 640,00 PLN'))
  })

  it('puste dane pokazują komunikaty i KPI z kreską', async () => {
    const data = payrollDataSchema.parse(rawPayroll)
    vi.spyOn(payrollDataSchema, 'parse').mockReturnValueOnce({
      ...data,
      payslips: [],
      taxDocuments: [],
      nextPayout: null,
    })
    const wrapper = await mountView()
    await flushPromises()

    expect(wrapper.findAll('[data-testid="erp-empty"]').map((el) => el.text())).toEqual([
      'Brak pasków wypłat.',
      'Brak dokumentów podatkowych.',
      'Brak danych o wynagrodzeniu.',
    ])
    expect(wrapper.find('[data-testid="erp-section-action"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="erp-kpi-value"]')[0]!.text()).toBe('—')
  })

  it('przy błędzie pokazuje komunikat i pozwala ponowić', async () => {
    vi.spyOn(payrollDataSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    const wrapper = await mountView()
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('Nie udało się wczytać wynagrodzeń.')
    expect(wrapper.get('h1').text()).toBe('Wynagrodzenia')
    const retry = wrapper.findAll('button').find((b) => b.text() === 'Spróbuj ponownie')
    await retry!.trigger('click')
    await flushPromises()

    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="erp-kpi"]')).toHaveLength(4)
  })
})
