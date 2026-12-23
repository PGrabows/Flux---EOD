import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { AxiosResponse } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'

import { http } from '@/api/http'
import type { Permission } from '@/config/permissions'
import { createMockSession } from '@/features/auth/mocks/session'
import { useSessionStore } from '@/features/auth/stores/session'
import { apiAttachment, apiDetails, DOCUMENT_ID } from '@/features/documents/__tests__/apiFixtures'
import { downloadBlob } from '@/lib/download'
import { apiError } from '@/test/http'
import { createTestRouter } from '@/test/router'
import DocumentCreateView from '@/views/DocumentCreateView.vue'
import DocumentDetailsView from '@/views/DocumentDetailsView.vue'

vi.mock('vue-sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}))
vi.mock('@/lib/download', () => ({ downloadBlob: vi.fn() }))

const DOCUMENT_URL = `/documents/${DOCUMENT_ID}`
const PDF = apiAttachment('pdf')
const IMAGE = apiAttachment('image')

const HISTORY = {
  items: [
    {
      id: 'e1',
      at: '2026-10-28T10:00:00+00:00',
      actor: 'Jan Testowy',
      action: 'created',
      changes: null,
      note: 'Pilne',
    },
  ],
}

let wrapper: VueWrapper | undefined

/** Odpowiedzi serwera wg adresu; błąd jako wartość jest rzucany. */
async function mountView(
  responses: Record<string, unknown>,
  { id = DOCUMENT_ID, query = '' }: { id?: string; query?: string } = {},
) {
  const get = vi.spyOn(http, 'get').mockImplementation(async (url) => {
    const data = responses[url]
    if (data instanceof Error) throw data
    if (data === undefined) throw new Error(`Nieoczekiwane żądanie: ${url}`)
    return { data } as AxiosResponse
  })
  const router = await createTestRouter(`/documents/${id}${query}`)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  wrapper = mount(DocumentDetailsView, {
    props: { id },
    attachTo: document.body,
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
  })
  await flushPromises()
  return { w: wrapper, get, router }
}

const serve = (details: unknown = apiDetails()) => ({
  [DOCUMENT_URL]: details,
  [`${DOCUMENT_URL}/history`]: HISTORY,
})

function signInWith(...permissions: Permission[]) {
  useSessionStore().setSession({ ...createMockSession(), permissions })
}

const tabNames = (w: VueWrapper) =>
  w
    .findAll('[role="tab"]')
    .map((tab) => tab.attributes('data-testid')?.replace('document-tab-', ''))
const button = (w: VueWrapper, label: string) =>
  w.findAll('button').find((item) => item.text() === label)

beforeEach(() => {
  signInWith(
    'documents:view',
    'documents:preview',
    'documents:download',
    'workflow:approve',
    'workflow:reject',
    'workflow:history:view',
  )
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

describe('DocumentDetailsView – dane z API', () => {
  it('pokazuje dokument bez obiegu, komentarzy i decyzji, które nie mają backendu', async () => {
    const { w } = await mountView(serve())

    expect(w.get('h1').text()).toBe('Faktura testowa')
    expect(w.text()).toContain('FV/10/2026/0457')
    expect(w.text()).toContain('Nexora Sp. z o.o.')
    expect(w.text()).not.toContain('Przebieg obiegu dokumentu')
    expect(button(w, 'Zaakceptuj')).toBeUndefined()
    expect(button(w, 'Odrzuć')).toBeUndefined()
    expect(tabNames(w)).toEqual(['info', 'finance', 'attachments', 'history'])
  })

  it('finanse bez nazwy i stanu budżetu', async () => {
    const { w } = await mountView(serve(), { query: '?tab=finance' })

    expect(w.get('[data-testid="finance-order"]').text()).toContain('77,01')
    const budget = w.get('[data-testid="finance-budget"]')
    expect(budget.text()).toContain('FIN-2026-01')
    expect(budget.text()).toContain('Pilne')
    expect(budget.text()).not.toContain('Pozostało po zaksięgowaniu')
  })

  it.each([403, 404])('%i pokazuje „Nie znaleziono dokumentu” bez ponawiania', async (status) => {
    const { w, get } = await mountView({ [DOCUMENT_URL]: apiError(status, 'x') })

    expect(w.get('h1').text()).toBe('Nie znaleziono dokumentu')
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('niepoprawne id z adresu nie trafia do serwera', async () => {
    const { w, get } = await mountView({}, { id: 'abc' })

    expect(w.get('h1').text()).toBe('Nie znaleziono dokumentu')
    expect(get).not.toHaveBeenCalled()
  })

  it('historia pochodzi z osobnego zapytania, a jej błąd nie chowa dokumentu', async () => {
    const { w } = await mountView(serve(), { query: '?tab=history' })
    const entry = w.get('[data-testid="document-history-entry"]')
    expect(entry.text()).toContain('Zarejestrowano dokument')
    expect(entry.text()).toContain('Pilne')
    wrapper?.unmount()

    const { w: failing } = await mountView(
      { [DOCUMENT_URL]: apiDetails(), [`${DOCUMENT_URL}/history`]: apiError(400) },
      { query: '?tab=history' },
    )
    expect(failing.get('h1').text()).toBe('Faktura testowa')
    expect(failing.get('[role="alert"]').text()).toContain('Nie udało się wczytać historii.')
  })

  it('bez uprawnienia do historii nie pyta o nią i nie pokazuje zakładki', async () => {
    signInWith('documents:view')
    const { w, get } = await mountView(serve(), { query: '?tab=history' })

    expect(tabNames(w)).not.toContain('history')
    expect(w.get('[data-testid="document-tab-info"]').attributes('aria-selected')).toBe('true')
    expect(get).toHaveBeenCalledTimes(1)
  })
})

describe('DocumentDetailsView – pliki', () => {
  const attachments = { query: '?tab=attachments' }

  it('PDF otwiera się w nowej karcie, a obraz w dialogu', async () => {
    const { w } = await mountView(serve(), attachments)

    const pdf = w.get('a[aria-label="Podgląd Faktura.pdf (nowa karta)"]')
    expect(pdf.attributes()).toMatchObject({
      href: `/api${DOCUMENT_URL}/attachments/${PDF.id}/preview`,
      target: '_blank',
      rel: 'noopener noreferrer',
    })

    await w.get('button[aria-label="Podgląd Skan.png"]').trigger('click')
    await flushPromises()
    const image = document.body.querySelector('[data-testid="document-image-preview"] img')!
    expect(image.getAttribute('src')).toBe(`/api${DOCUMENT_URL}/attachments/${IMAGE.id}/preview`)

    image.dispatchEvent(new Event('error'))
    await flushPromises()
    expect(document.body.textContent).toContain('Nie udało się wczytać podglądu.')
  })

  it('pobiera plik pod oryginalną nazwą', async () => {
    const file = new Blob(['%PDF-'])
    const { w } = await mountView(
      { ...serve(), [`${DOCUMENT_URL}/attachments/${PDF.id}/download`]: file },
      attachments,
    )

    await w.get('button[aria-label="Pobierz Faktura.pdf"]').trigger('click')
    await flushPromises()
    expect(downloadBlob).toHaveBeenCalledExactlyOnceWith(file, 'Faktura.pdf')
  })

  it('po nieudanym pobraniu pokazuje błąd i odświeża dokument', async () => {
    const { w, get } = await mountView(
      { ...serve(), [`${DOCUMENT_URL}/attachments/${PDF.id}/download`]: apiError(404) },
      attachments,
    )
    get.mockClear()

    await w.get('button[aria-label="Pobierz Faktura.pdf"]').trigger('click')
    await flushPromises()

    expect(downloadBlob).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith('Nie udało się pobrać pliku Faktura.pdf.')
    expect(get.mock.calls.map(([url]) => url)).toContain(DOCUMENT_URL)
  })

  it('bez uprawnień nie ma podglądu ani pobierania', async () => {
    signInWith('documents:view')
    const { w } = await mountView(serve(), attachments)

    expect(w.findAll('[data-testid="document-attachment"]')).toHaveLength(2)
    expect(w.find('[aria-label^="Podgląd "]').exists()).toBe(false)
    expect(w.find('[aria-label^="Pobierz "]').exists()).toBe(false)
    expect(button(w, 'Pobierz')).toBeUndefined()
  })

  it('główne „Pobierz”: brak plików – ukryte, jeden – pobiera, kilka – lista plików', async () => {
    const { w: empty } = await mountView(serve(apiDetails({ attachments: [] })))
    expect(button(empty, 'Pobierz')).toBeUndefined()
    empty.unmount()

    const { w: single } = await mountView({
      ...serve(apiDetails({ attachments: [PDF] })),
      [`${DOCUMENT_URL}/attachments/${PDF.id}/download`]: new Blob(['x']),
    })
    await button(single, 'Pobierz')!.trigger('click')
    await flushPromises()
    expect(downloadBlob).toHaveBeenCalledTimes(1)
    single.unmount()

    const { w: many, router } = await mountView(serve())
    await button(many, 'Pobierz')!.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query.tab).toBe('attachments')
    expect(downloadBlob).toHaveBeenCalledTimes(1)
  })
})

describe('DocumentCreateView poza demo', () => {
  it('nie pokazuje formularza, który zapisywałby tylko w pamięci przeglądarki', async () => {
    signInWith('documents:view', 'documents:upload')
    const router = await createTestRouter('/documents/new')
    wrapper = mount(DocumentCreateView, { global: { plugins: [router] } })

    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.get('a').attributes('href')).toBe('/documents')
  })
})
