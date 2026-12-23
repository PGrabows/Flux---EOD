import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'

import { fetchDocumentDetails } from '@/features/documents/api/documentDetails'
import { resetDocumentMockStore } from '@/features/documents/mocks/documentStore'
import { NBSP } from '@/lib/format'
import { createTestRouter } from '@/test/router'
import DocumentCreateView from '@/views/DocumentCreateView.vue'

vi.mock('vue-sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  }),
}))

const text = (value: string) => value.replaceAll(NBSP, ' ').replace(/\s+/g, ' ').trim()

let wrapper: VueWrapper | undefined

/** VeeValidate odracza walidację schematu (debounce ~5 ms) – czekamy dłużej niż mikrotaski. */
async function settle() {
  for (let i = 0; i < 3; i += 1) {
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

async function mountView() {
  const router = await createTestRouter('/documents/new')
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  wrapper = mount(DocumentCreateView, {
    attachTo: document.body,
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
  })
  await settle()
  return { w: wrapper, router }
}

// Widok na danych demo (`build:demo`); ścieżkę z API sprawdza DocumentFormApi.spec.ts.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 7, 9, 30) })
  vi.stubEnv('VITE_DEMO_MODE', 'true')
})

afterEach(() => {
  vi.useRealTimers()
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  resetDocumentMockStore()
  vi.clearAllMocks()
})

function stepStates(w: VueWrapper) {
  return w.findAll('[data-testid="form-step"]').map((step) => step.attributes('data-state'))
}

async function next(w: VueWrapper) {
  await w.get('form').trigger('submit')
  await settle()
}

async function fill(w: VueWrapper, values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) {
    await w.get(`[name="${name}"]`).setValue(value)
    await w.get(`[name="${name}"]`).trigger('blur')
  }
  await settle()
}

async function fillInfo(w: VueWrapper) {
  await fill(w, { type: 'invoice' })
  await fill(w, {
    subtype: 'cost',
    title: 'Licencje 2026',
    archiveNumber: 'ARCH/2026/FK/00457',
    recipient: 'Michał Zawadzki',
    description: 'Faktura za licencje oprogramowania.',
  })
}

async function fillFinance(w: VueWrapper, budgetCode = 'FIN-2026-01') {
  await fill(w, {
    netAmount: '18 450,00',
    poCode: 'PO-2026-0312',
    poAmount: '24 000,00',
    paymentDueDate: '2026-11-10',
    budgetCode,
  })
}

describe('DocumentCreateView', () => {
  it('pokazuje nagłówek, okruszki i pierwszy krok kreatora', async () => {
    const { w } = await mountView()

    expect(w.get('h1').text()).toBe('Dodaj dokument')
    expect(w.get('nav[aria-label="Ścieżka nawigacji"] [aria-current="page"]').text()).toBe(
      'Nowy dokument',
    )
    expect(w.get('[data-testid="form-step-counter"]').text()).toBe('Krok 1 z 4')
    expect(stepStates(w)).toEqual(['current', 'pending', 'pending', 'pending'])
    expect(w.findAll('[data-testid="form-step-status"]').map((s) => s.text())).toEqual([
      'W trakcie',
      'Do uzupełnienia',
      'Do uzupełnienia',
      'Do uzupełnienia',
    ])
    expect(w.find('[data-testid="form-section-info"]').exists()).toBe(true)
    expect(w.find('[data-testid="register-document"]').exists()).toBe(false)
  })

  it('„Dalej” z pustymi polami blokuje przejście, pokazuje błędy i ustawia fokus', async () => {
    const { w } = await mountView()
    await next(w)

    expect(w.get('[data-testid="form-step-counter"]').text()).toBe('Krok 1 z 4')
    const typeSelect = w.get('select[name="type"]')
    expect(typeSelect.attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(typeSelect.element)
    expect(w.text()).toContain('Wybierz rodzaj dokumentu')
    expect(w.text()).toContain('Podaj numer archiwalny')
  })

  it('przechodzi przez kroki, a „Wstecz” zachowuje wartości', async () => {
    const { w } = await mountView()
    await fillInfo(w)
    await next(w)

    expect(w.get('[data-testid="form-step-counter"]').text()).toBe('Krok 2 z 4')
    expect(stepStates(w)).toEqual(['completed', 'current', 'pending', 'pending'])
    expect(document.activeElement?.textContent?.trim()).toBe('Dane finansowe')

    await w.get('[name="netAmount"]').setValue('18450')
    await settle()
    expect((w.get('[data-testid="gross-amount"]').element as HTMLInputElement).value).toBe(
      `22${NBSP}693,50`,
    )

    const back = w.findAll('button').find((button) => button.text() === 'Wstecz')!
    await back.trigger('click')
    await settle()

    expect(w.get('[data-testid="form-step-counter"]').text()).toBe('Krok 1 z 4')
    expect((w.get('[name="title"]').element as HTMLInputElement).value).toBe('Licencje 2026')
    expect((w.get('select[name="subtype"]').element as HTMLSelectElement).value).toBe('cost')

    await next(w)
    expect((w.get('[name="netAmount"]').element as HTMLInputElement).value).toBe('18450')
  })

  it('przekroczenie budżetu pokazuje alert i wymaga uzasadnienia', async () => {
    const { w } = await mountView()
    await fillInfo(w)
    await next(w)
    await fillFinance(w)

    expect(text(w.get('[data-testid="budget-info"]').text())).toBe(
      'Pozostało 38 056,50 PLN z 120 000,00 PLN · po rejestracji 15 363,00 PLN',
    )
    expect(w.find('[data-testid="budget-overrun-alert"]').exists()).toBe(false)

    await fill(w, { budgetCode: 'FIN-2026-02' })
    expect(text(w.get('[data-testid="budget-info"]').text())).toBe(
      'Pozostało 12 500,00 PLN z 80 000,00 PLN · przekroczenie o 10 193,50 PLN',
    )
    expect(text(w.get('[data-testid="budget-overrun-alert"]').text())).toContain(
      'Wartość brutto dokumentu (22 693,50 PLN) przekracza dostępną kwotę budżetu.',
    )

    await next(w)
    expect(w.get('[data-testid="form-step-counter"]').text()).toBe('Krok 2 z 4')
    expect(w.text()).toContain('Podaj uzasadnienie przekroczenia budżetu')

    await fill(w, { overrunJustification: 'Pilne wdrożenie modułu raportowego.' })
    await next(w)
    expect(w.get('[data-testid="form-step-counter"]').text()).toBe('Krok 3 z 4')
  })

  it('rejestruje dokument z podsumowania i przechodzi do jego szczegółów', async () => {
    const { w, router } = await mountView()
    await fillInfo(w)
    await next(w)
    await fillFinance(w)
    await next(w)
    await fill(w, { seller: 'Nexora Sp. z o.o.', buyer: 'Fluxis Sp. z o.o.' })
    await next(w)

    expect(w.get('[data-testid="form-step-counter"]').text()).toBe('Krok 4 z 4')
    const input = w.get('[data-testid="attachments-input"]')
    const pdf = new File(['%PDF'], 'FV_10_2026_0457.pdf', { type: 'application/pdf' })
    const exe = new File(['MZ'], 'wirus.exe', { type: 'application/x-msdownload' })
    Object.defineProperty(input.element, 'files', { value: [pdf, exe], configurable: true })
    await input.trigger('change')
    await settle()

    expect(w.findAll('[data-testid="form-attachment"]')).toHaveLength(1)
    expect(w.get('[data-testid="attachments-count"]').text()).toBe('1 plik')
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('wirus.exe'))

    expect(w.get('[data-testid="form-next"]').text()).toBe('Przejdź do podsumowania')
    await next(w)

    expect(w.find('[data-testid="document-form-summary"]').exists()).toBe(true)
    expect(w.find('[data-testid="form-step"]').exists()).toBe(false)
    expect(w.get('[data-testid="readiness-count"]').text()).toBe('14 z 14')
    expect(
      w
        .findAll('[data-testid="registration-readiness"] li')
        .map((li) => li.attributes('data-complete')),
    ).toEqual(['true', 'true', 'true', 'true'])

    await w.get('[data-testid="register-document"]').trigger('click')
    await settle()

    expect(toast.success).toHaveBeenCalledWith('Zarejestrowano dokument DOC-2026-00185.')
    expect(router.currentRoute.value.name).toBe('document-details')
    expect(router.currentRoute.value.params.id).toBe('doc-00185')
    const saved = await fetchDocumentDetails('doc-00185')
    expect(saved?.title).toBe('Licencje 2026')
    expect(saved?.attachments.map((attachment) => attachment.fileName)).toEqual([
      'FV_10_2026_0457.pdf',
    ])
  })

  it('w podsumowaniu błędy blokują rejestrację', async () => {
    const { w, router } = await mountView()
    await fillInfo(w)
    await next(w)
    await fillFinance(w)
    await next(w)
    await fill(w, { seller: 'Nexora Sp. z o.o.', buyer: 'Fluxis Sp. z o.o.' })
    await next(w)
    await next(w)

    await fill(w, { buyer: 'Nieznana firma' })
    expect(w.get('[data-testid="readiness-count"]').text()).toBe('13 z 14')

    await w.get('[data-testid="register-document"]').trigger('click')
    await settle()

    expect(toast.success).not.toHaveBeenCalled()
    expect(router.currentRoute.value.name).toBe('document-new')
    expect(document.activeElement).toBe(w.get('[name="buyer"]').element)
  })

  it('„Zapisz wersję roboczą” informuje o niedostępnej akcji, „Anuluj” wraca do listy', async () => {
    const { w } = await mountView()
    const draft = w.findAll('button').find((button) => button.text() === 'Zapisz wersję roboczą')!
    await draft.trigger('click')
    expect(toast.info).toHaveBeenCalledWith('Zapisywanie wersji roboczej będzie dostępne wkrótce.')

    const cancel = w.findAll('a').find((link) => link.text() === 'Anuluj')!
    expect(cancel.attributes('href')).toBe('/documents')
  })
})
