import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'vue-sonner'

import { documentListSchema } from '@/features/documents/schemas'
import { createTestRouter } from '@/test/router'
import DocumentsView from '@/views/DocumentsView.vue'

vi.mock('vue-sonner', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), warning: vi.fn(), info: vi.fn() }),
}))

let wrapper: ReturnType<typeof mount> | undefined

let queryClient: QueryClient

async function mountView() {
  const router = await createTestRouter('/documents')
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  wrapper = mount(DocumentsView, {
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
  })
  return wrapper
}

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('DocumentsView', () => {
  it('pokazuje szkielet podczas wczytywania, a potem listę dokumentów', async () => {
    const w = await mountView()

    expect(w.find('[data-testid="documents-loading"]').attributes('aria-busy')).toBe('true')
    await flushPromises()

    expect(w.get('h1').text()).toBe('Dokumenty')
    expect(w.find('[data-testid="documents-loading"]').exists()).toBe(false)
    expect(w.get('[data-testid="documents-count"]').text()).toBe('26 dokumentów')
    expect(w.findAll('[data-testid="document-row"]')).toHaveLength(5)
  })

  it('„Dodaj dokument” pokazuje informację o niedostępnej akcji', async () => {
    const w = await mountView()
    await flushPromises()

    const add = w.findAll('button').find((button) => button.text() === 'Dodaj dokument')
    await add!.trigger('click')
    expect(toast.info).toHaveBeenLastCalledWith('Dodawanie dokumentów będzie dostępne wkrótce.')
  })

  it('„Szczegóły” w wierszu prowadzi do widoku szczegółów dokumentu', async () => {
    const w = await mountView()
    await flushPromises()

    const link = w.get('[data-testid="document-row"] a[aria-label^="Szczegóły dokumentu"]')
    expect(link.text()).toBe('Szczegóły')
    expect(link.attributes('aria-label')).toBe('Szczegóły dokumentu DOC-2026-00184')
    expect(link.attributes('href')).toBe('/documents/doc-00184')
    expect(toast.info).not.toHaveBeenCalled()
  })

  it('przy błędzie pokazuje komunikat i pozwala ponowić', async () => {
    // Odrzucenie danych przez walidację schematu = błąd zapytania.
    vi.spyOn(documentListSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    const w = await mountView()
    await flushPromises()

    expect(w.get('[role="alert"]').text()).toContain('Nie udało się wczytać dokumentów.')

    const retry = w.findAll('button').find((button) => button.text() === 'Spróbuj ponownie')
    await retry!.trigger('click')
    await flushPromises()

    expect(w.find('[role="alert"]').exists()).toBe(false)
    expect(w.findAll('[data-testid="document-row"]')).toHaveLength(5)
  })

  it('błąd odświeżenia nie chowa już wczytanej listy', async () => {
    const w = await mountView()
    await flushPromises()

    vi.spyOn(documentListSchema, 'parse').mockImplementationOnce(() => {
      throw new Error('boom')
    })
    await queryClient.refetchQueries()
    await flushPromises()

    expect(w.find('[role="alert"]').exists()).toBe(false)
    expect(w.findAll('[data-testid="document-row"]')).toHaveLength(5)
  })
})
