import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { toast } from 'vue-sonner'

import { documentListSchema } from '@/features/documents/schemas'
import { createTestRouter } from '@/test/router'
import DocumentsView from '@/views/DocumentsView.vue'

vi.mock('vue-sonner', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), warning: vi.fn(), info: vi.fn() }),
}))

/** Nadpisanie uprawnień mocka użytkownika (null – domyślne uprawnienia SysAdmina). */
const permissionsOverride = vi.hoisted(() => ({ value: null as string[] | null }))

vi.mock('@/features/auth/composables/useCurrentUser', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/auth/composables/useCurrentUser')>()
  return {
    useCurrentUser: () => {
      const { user } = actual.useCurrentUser()
      return {
        user: computed(() =>
          permissionsOverride.value
            ? { ...user.value, permissions: permissionsOverride.value }
            : user.value,
        ),
      }
    },
  }
})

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

// Widok na danych demo (`build:demo`); ścieżkę z API sprawdzają testy DocumentsListPanel i useDocumentList.
beforeEach(() => {
  vi.stubEnv('VITE_DEMO_MODE', 'true')
})

afterEach(() => {
  permissionsOverride.value = null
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

  it('„Dodaj dokument” jest linkiem do formularza nowego dokumentu', async () => {
    const w = await mountView()
    await flushPromises()

    const add = w.findAll('a').find((link) => link.text() === 'Dodaj dokument')
    expect(add?.attributes('href')).toBe('/documents/new')
    expect(w.findAll('button').some((button) => button.text() === 'Dodaj dokument')).toBe(false)
  })

  it('bez documents:upload nie pokazuje „Dodaj dokument”', async () => {
    permissionsOverride.value = ['documents:view']
    const w = await mountView()
    await flushPromises()

    expect(w.text()).not.toContain('Dodaj dokument')
  })

  it('poza demo „Dodaj dokument” jest ukryte do podłączenia formularza', async () => {
    vi.stubEnv('VITE_DEMO_MODE', 'false')
    const w = await mountView()

    expect(w.text()).not.toContain('Dodaj dokument')
  })

  it('poza demo „Dodaj dokument” jest ukryte do podłączenia formularza', async () => {
    vi.stubEnv('VITE_DEMO_MODE', 'false')
    const w = await mountView()

    expect(w.text()).not.toContain('Dodaj dokument')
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
