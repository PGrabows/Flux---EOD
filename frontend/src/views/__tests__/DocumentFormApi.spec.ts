import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { AxiosResponse } from 'axios'
import { AxiosError } from 'axios'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Component } from 'vue'
import { toast } from 'vue-sonner'

import { http } from '@/api/http'
import { apiAttachment, apiDetails, DOCUMENT_ID } from '@/features/documents/__tests__/apiFixtures'
import { apiError } from '@/test/http'
import { createTestRouter } from '@/test/router'
import DocumentCreateView from '@/views/DocumentCreateView.vue'
import DocumentEditView from '@/views/DocumentEditView.vue'

vi.mock('vue-sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}))

const URL = `/documents/${DOCUMENT_ID}`
const FILES_URL = `${URL}/attachments`
const PDF = apiAttachment('pdf')
const IMAGE = apiAttachment('image')
const RECIPIENT = { id: 'u1', name: 'Anna Lis', department: null }
const NEXORA = { id: 'c1', name: 'Nexora Sp. z o.o.', nip: '5213456784' }
const FLUXIS = { id: 'c2', name: 'Fluxis Sp. z o.o.', nip: '5831002033' }

/** Dokument, który przechodzi walidację formularza edycji. */
const editableDetails = (overrides: Record<string, unknown> = {}) =>
  apiDetails({
    recipient: RECIPIENT,
    archiveNumber: 'ARCH/1',
    parties: [
      { role: 'seller', contractorId: 'c1', name: NEXORA.name, nip: NEXORA.nip },
      { role: 'buyer', contractorId: 'c2', name: FLUXIS.name, nip: FLUXIS.nip },
    ],
    ...overrides,
  })

let wrapper: VueWrapper | undefined
/** Kolejne odpowiedzi wg „METODA adres”; ostatnia się powtarza, błąd jest rzucany. */
let responses: Record<string, unknown[]>
let requests: { key: string; body: unknown }[]

const bodiesOf = (key: string) =>
  requests.filter((item) => item.key === key).map(({ body }) => body)
const writes = () => requests.map(({ key }) => key).filter((key) => !key.startsWith('GET'))

function respond(method: string) {
  return async (url: string, body?: unknown) => {
    const key = `${method} ${url}`
    requests.push({ key, body: ['POST', 'PATCH'].includes(method) ? body : undefined })
    const queue = responses[key]
    if (!queue) throw new Error(`Nieoczekiwane żądanie: ${key}`)
    const data = queue.length > 1 ? queue.shift() : queue[0]
    if (data instanceof Error) throw data
    return { data } as AxiosResponse
  }
}

/** VeeValidate odracza walidację schematu (~5 ms) – czekamy dłużej niż mikrotaski. */
async function settle() {
  for (let i = 0; i < 4; i += 1) {
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

async function mountView(view: Component, path: string, props: Record<string, unknown> = {}) {
  const router = await createTestRouter(path)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  wrapper = mount(view, {
    props,
    attachTo: document.body,
    global: { plugins: [router, [VueQueryPlugin, { queryClient }]] },
  })
  await settle()
  return { w: wrapper, router }
}

async function fill(w: VueWrapper, values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) {
    await w.get(`[name="${name}"]`).setValue(value)
    await w.get(`[name="${name}"]`).trigger('blur')
  }
  await settle()
}

async function click(w: VueWrapper, selector: string) {
  await w.get(selector).trigger('click')
  await settle()
}

async function clickText(w: VueWrapper, label: string) {
  await w
    .findAll('button')
    .find((button) => button.text() === label)!
    .trigger('click')
  await settle()
}

async function pickFiles(w: VueWrapper, testId: string, ...names: string[]) {
  const input = w.get(`[data-testid="${testId}"]`)
  const files = names.map((name) => new File(['%PDF'], name, { type: 'application/pdf' }))
  Object.defineProperty(input.element, 'files', { value: files, configurable: true })
  await input.trigger('change')
  await settle()
}

const fieldValue = (w: VueWrapper, name: string) =>
  (w.get(`[name="${name}"]`).element as HTMLInputElement).value
const taskStatuses = (w: VueWrapper) =>
  w.findAll('[data-testid="file-task"]').map((task) => task.attributes('data-status'))

beforeEach(() => {
  requests = []
  responses = {
    'GET /documents/form-dictionaries': [
      { recipients: [RECIPIENT], contractors: [FLUXIS, NEXORA], types: [] },
    ],
    [`GET ${URL}`]: [editableDetails()],
  }
  vi.spyOn(http, 'get').mockImplementation(respond('GET') as typeof http.get)
  vi.spyOn(http, 'post').mockImplementation(respond('POST') as typeof http.post)
  vi.spyOn(http, 'patch').mockImplementation(respond('PATCH') as typeof http.patch)
  vi.spyOn(http, 'delete').mockImplementation(respond('DELETE') as typeof http.delete)
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('rejestracja przez API', () => {
  async function openSummary(files: string[] = []) {
    const { w, router } = await mountView(DocumentCreateView, '/documents/new')
    const next = async () => {
      await w.get('form').trigger('submit')
      await settle()
    }
    await fill(w, { type: 'regulation' })
    await fill(w, {
      subtype: 'work-rules',
      archiveNumber: 'ARCH/1',
      recipient: 'u1',
      description: 'Regulamin pracy',
    })
    await next()
    await next()
    await next()
    if (files.length > 0) await pickFiles(w, 'attachments-input', ...files)
    await next()
    expect(w.find('[data-testid="document-form-summary"]').exists()).toBe(true)
    return { w, router }
  }

  it('nie pyta o numer ani datę rejestracji i nie pokazuje akcji bez backendu', async () => {
    const { w } = await mountView(DocumentCreateView, '/documents/new')
    expect(w.find('[name="number"]').exists()).toBe(false)
    expect(w.get('[data-testid="form-number-note"]').text()).toContain('nada system')
    expect(w.text()).not.toContain('Zapisz wersję roboczą')
  })

  it('wysyła dane i przechodzi do dokumentu', async () => {
    responses['POST /documents'] = [editableDetails({ attachments: [] })]
    const { w, router } = await openSummary()

    await click(w, '[data-testid="register-document"]')

    expect(bodiesOf('POST /documents')).toEqual([
      expect.objectContaining({
        type: 'regulation',
        recipientId: 'u1',
        title: null,
        finance: null,
        parties: [],
      }),
    ])
    expect(toast.success).toHaveBeenCalledWith('Zarejestrowano dokument DOC-2026-00001.')
    expect(router.currentRoute.value.path).toBe(URL)
  })

  it('podwójne kliknięcie rejestruje jeden dokument', async () => {
    responses['POST /documents'] = [editableDetails({ attachments: [] })]
    const { w } = await openSummary()
    const button = w.get('[data-testid="register-document"]')
    void button.trigger('click')
    void button.trigger('click')
    await settle()
    expect(bodiesOf('POST /documents')).toHaveLength(1)
  })

  it('po nieudanym pliku ponawia tylko nieudane, bez ponownej rejestracji', async () => {
    responses['POST /documents'] = [editableDetails({ attachments: [] })]
    responses[`POST ${FILES_URL}`] = [
      editableDetails({ attachments: [PDF] }),
      apiError(500, 'internal_error'),
      editableDetails({ attachments: [PDF, IMAGE] }),
    ]
    const { w, router } = await openSummary(['a.pdf', 'b.pdf'])

    await click(w, '[data-testid="register-document"]')
    expect(taskStatuses(w)).toEqual(['done', 'failed'])
    expect(w.get('[role="alert"]').text()).toContain('Dane dokumentu są zapisane')
    expect(router.currentRoute.value.name).toBe('document-new')

    await clickText(w, 'Ponów nieudane')
    const sent = bodiesOf(`POST ${FILES_URL}`).map(
      (body) => ((body as FormData).get('file') as File).name,
    )
    expect(sent).toEqual(['a.pdf', 'b.pdf', 'b.pdf'])
    expect(bodiesOf('POST /documents')).toHaveLength(1)
    expect(router.currentRoute.value.path).toBe(URL)
  })

  it('zerwane połączenie zatrzymuje kolejkę, a zapisany plik nie jest wysyłany drugi raz', async () => {
    responses['POST /documents'] = [editableDetails({ attachments: [] })]
    responses[`POST ${FILES_URL}`] = [
      new AxiosError('Network Error'),
      editableDetails({ attachments: [PDF, IMAGE] }),
    ]
    responses[`GET ${URL}`] = [
      editableDetails({ attachments: [{ ...PDF, fileName: 'a.pdf', sizeBytes: 4 }] }),
    ]
    const { w, router } = await openSummary(['a.pdf', 'b.pdf'])

    await click(w, '[data-testid="register-document"]')
    expect(taskStatuses(w)).toEqual(['failed', 'failed'])
    expect(w.text()).toContain('Nie wysłano.')

    await clickText(w, 'Ponów nieudane')
    expect(bodiesOf(`POST ${FILES_URL}`)).toHaveLength(2)
    expect(router.currentRoute.value.path).toBe(URL)
  })

  it('konflikt wersji przy pliku jest ponawiany automatycznie', async () => {
    responses['POST /documents'] = [editableDetails({ attachments: [] })]
    responses[`POST ${FILES_URL}`] = [
      apiError(409, 'stale_version'),
      editableDetails({ attachments: [PDF] }),
    ]
    const { w, router } = await openSummary(['a.pdf'])
    await click(w, '[data-testid="register-document"]')
    expect(router.currentRoute.value.path).toBe(URL)
  })

  it('brak odpowiedzi nie sugeruje ponowienia w ciemno, a dane zostają', async () => {
    responses['POST /documents'] = [new AxiosError('Network Error')]
    const { w } = await openSummary()
    await click(w, '[data-testid="register-document"]')
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Sprawdź listę dokumentów'))
    expect(fieldValue(w, 'description')).toBe('Regulamin pracy')
  })

  it('błąd 422 pokazuje przy polu', async () => {
    responses['POST /documents'] = [
      apiError(422, 'validation_error', {}, {}, [{ field: 'recipientId', message: 'x' }]),
    ]
    const { w } = await openSummary()
    await click(w, '[data-testid="register-document"]')
    expect(w.get('[name="recipient"]').attributes('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(w.get('[name="recipient"]').element)
  })

  it('dodaje firmę do słownika i wybiera ją w polu', async () => {
    responses['POST /contractors'] = [
      apiError(409, 'already_exists'),
      { id: 'c3', name: 'Nowa SA', nip: '5260250995' },
    ]
    const { w } = await openSummary()
    await w.get('[name="seller"]').setValue('Nowa SA')
    await click(w, '[aria-label="Dodaj nową firmę: Sprzedawca"]')

    const dialog = document.body.querySelector('[data-testid="contractor-dialog"]')!
    const nip = dialog.querySelector<HTMLInputElement>('[name="contractorNip"]')!
    const submit = async (value: string) => {
      nip.value = value
      nip.dispatchEvent(new Event('input'))
      dialog
        .querySelector('form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await settle()
    }
    await submit('526-025-09-94')
    expect(dialog.textContent).toContain('Niepoprawny NIP')
    expect(bodiesOf('POST /contractors')).toHaveLength(0)

    await submit('526-025-09-95')
    expect(dialog.textContent).toContain('jest już w słowniku')
    await submit('526-025-09-95')
    expect(bodiesOf('POST /contractors').at(-1)).toEqual({ name: 'Nowa SA', nip: '5260250995' })
    expect(fieldValue(w, 'seller')).toBe('Nowa SA · NIP 526-025-09-95')
    expect(w.get('[name="seller"]').attributes('aria-invalid')).toBeUndefined()
    expect(bodiesOf('POST /documents')).toHaveLength(0)
  })
})

describe('edycja przez API', () => {
  const open = () => mountView(DocumentEditView, `${URL}/edit`, { id: DOCUMENT_ID })

  it('wysyła tylko zmienione pola z wersją dokumentu', async () => {
    responses[`PATCH ${URL}`] = [editableDetails({ rowVersion: 4 })]
    const { w, router } = await open()
    expect(fieldValue(w, 'title')).toBe('Faktura testowa')
    expect(fieldValue(w, 'seller')).toBe('Nexora Sp. z o.o. · NIP 521-345-67-84')

    await fill(w, { description: 'Nowy opis' })
    await click(w, '[data-testid="save-document"]')

    expect(bodiesOf(`PATCH ${URL}`)).toEqual([{ rowVersion: 3, description: 'Nowy opis' }])
    expect(toast.success).toHaveBeenCalledWith('Zapisano zmiany.')
    expect(router.currentRoute.value.path).toBe(URL)
  })

  it('bez zmian niczego nie wysyła', async () => {
    const { w, router } = await open()
    await click(w, '[data-testid="save-document"]')
    expect(writes()).toEqual([])
    expect(router.currentRoute.value.path).toBe(URL)
  })

  it('po konflikcie zachowuje wpis, odświeża resztę pól i zapisuje z nową wersją', async () => {
    responses[`GET ${URL}`] = [
      editableDetails(),
      editableDetails({ rowVersion: 7, description: 'Cudzy opis', archiveNumber: 'ARCH/2' }),
    ]
    responses[`PATCH ${URL}`] = [apiError(409, 'stale_version'), editableDetails({ rowVersion: 8 })]
    const { w, router } = await open()

    await fill(w, { description: 'Mój opis' })
    await click(w, '[data-testid="save-document"]')

    const alert = w.get('[data-testid="edit-conflict"]')
    expect(alert.text()).toContain('Opis')
    expect(alert.text()).toContain('Cudzy opis')
    expect(document.activeElement).toBe(alert.element)
    expect(fieldValue(w, 'description')).toBe('Mój opis')
    expect(fieldValue(w, 'archiveNumber')).toBe('ARCH/2')

    await click(w, '[data-testid="save-document"]')
    expect(bodiesOf(`PATCH ${URL}`).at(-1)).toEqual({ rowVersion: 7, description: 'Mój opis' })
    expect(router.currentRoute.value.path).toBe(URL)
  })

  it('usuwa, zamienia i dodaje pliki po kolei, bez zbędnego zapisu pól', async () => {
    responses[`DELETE ${FILES_URL}/${PDF.id}`] = [editableDetails({ attachments: [IMAGE] })]
    responses[`POST ${FILES_URL}/${IMAGE.id}/versions`] = [
      editableDetails({ attachments: [IMAGE] }),
    ]
    responses[`POST ${FILES_URL}`] = [editableDetails()]
    const { w, router } = await open()

    await pickFiles(w, 'attachments-input', 'nowy.pdf')
    await click(w, `[aria-label="Zamień ${IMAGE.fileName}"]`)
    await pickFiles(w, 'replace-input', 'wersja2.pdf')
    await click(w, `[aria-label="Usuń ${PDF.fileName}"]`)
    expect(w.get('[data-testid="attachments-count"]').text()).toBe('2 pliki')

    await click(w, '[data-testid="save-document"]')
    expect(writes()).toEqual([
      `DELETE ${FILES_URL}/${PDF.id}`,
      `POST ${FILES_URL}/${IMAGE.id}/versions`,
      `POST ${FILES_URL}`,
    ])
    expect(router.currentRoute.value.path).toBe(URL)
  })

  it('cofnięcie usunięcia i zamiany niczego nie zmienia', async () => {
    const { w } = await open()
    await click(w, `[aria-label="Usuń ${PDF.fileName}"]`)
    await click(w, `[aria-label="Przywróć ${PDF.fileName}"]`)
    await click(w, `[aria-label="Zamień ${PDF.fileName}"]`)
    await pickFiles(w, 'replace-input', 'wersja2.pdf')
    await click(w, `[aria-label="Cofnij zamianę ${PDF.fileName}"]`)
    await click(w, '[data-testid="save-document"]')
    expect(writes()).toEqual([])
  })

  it('odbiorca bez aktywnego konta zostaje do wyboru', async () => {
    responses[`GET ${URL}`] = [
      editableDetails({ recipient: { id: 'u9', name: 'Były Pracownik', department: null } }),
    ]
    const { w } = await open()
    expect(fieldValue(w, 'recipient')).toBe('u9')
  })

  it('niedostępny lub zablokowany dokument nie pokazuje formularza', async () => {
    responses[`GET ${URL}`] = [apiError(404, 'not_found')]
    const { w } = await open()
    expect(w.find('[data-testid="document-not-found"]').exists()).toBe(true)
    w.unmount()

    responses[`GET ${URL}`] = [editableDetails({ allowedActions: [] })]
    const { w: locked } = await open()
    expect(locked.find('[data-testid="document-not-editable"]').exists()).toBe(true)
    expect(locked.find('form').exists()).toBe(false)
  })
})
