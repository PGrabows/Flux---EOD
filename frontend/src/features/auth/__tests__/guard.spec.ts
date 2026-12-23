import { type AxiosAdapter, AxiosError } from 'axios'
import { flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CSRF_HEADER, http } from '@/api/http'
import {
  installSessionExpiryHandler,
  SESSION_EXPIRED_REASON,
  useSessionStore,
} from '@/features/auth'
import { createMockSession } from '@/features/auth/mocks/session'
import { apiError } from '@/test/http'
import { createTestRouter } from '@/test/router'

// Widoki nie są tu renderowane – lekkie zamienniki leniwych tras.
vi.mock('@/views/LoginView.vue', () => ({ default: { render: () => null } }))
vi.mock('@/views/DocumentsView.vue', () => ({ default: { render: () => null } }))

/** Stan jak po starcie aplikacji: sesja jeszcze nieodczytana. */
function freshSessionStore() {
  setActivePinia(createPinia())
  return useSessionStore()
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('installAuthGuard', () => {
  it('niezalogowanego przekierowuje na /login z redirectem do żądanej ścieżki', async () => {
    useSessionStore().clear()

    const router = await createTestRouter('/documents?status=draft')

    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query).toEqual({ redirect: '/documents?status=draft' })
  })

  it('ekran logowania jest dostępny bez sesji', async () => {
    useSessionStore().clear()
    const router = await createTestRouter('/login')
    expect(router.currentRoute.value.fullPath).toBe('/login')
  })

  it('zalogowanego przepuszcza', async () => {
    const router = await createTestRouter('/documents')
    expect(router.currentRoute.value.name).toBe('documents')
  })

  it('przy starcie odczytuje sesję z GET /auth/me (raz) i zapamiętuje token CSRF', async () => {
    freshSessionStore()
    const session = { ...createMockSession(), csrfToken: 'csrf-me' }
    const get = vi.spyOn(http, 'get').mockResolvedValue({ data: session })

    const router = await createTestRouter('/documents')
    await router.push('/my-center')

    expect(router.currentRoute.value.name).toBe('my-center')
    expect(get).toHaveBeenCalledTimes(1)
    expect(get).toHaveBeenCalledWith('/auth/me')

    let sentToken: unknown
    const adapter: AxiosAdapter = async (config) => {
      sentToken = config.headers.get(CSRF_HEADER)
      return { data: null, status: 204, statusText: '', headers: {}, config }
    }
    await http.request({ url: '/test', method: 'post', adapter })
    expect(sentToken).toBe('csrf-me')
  })

  it('401 not_authenticated z /auth/me → logowanie bez komunikatu o wygaśnięciu', async () => {
    freshSessionStore()
    vi.spyOn(http, 'get').mockRejectedValue(apiError(401, 'not_authenticated'))

    const router = await createTestRouter('/documents')

    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.reason).toBeUndefined()
  })

  it('401 session_expired z /auth/me → logowanie z komunikatem o wygaśnięciu', async () => {
    freshSessionStore()
    vi.spyOn(http, 'get').mockRejectedValue(apiError(401, 'session_expired'))

    const router = await createTestRouter('/documents')

    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query).toEqual({
      redirect: '/documents',
      reason: SESSION_EXPIRED_REASON,
    })
  })

  it.each([
    ['błąd sieci', new AxiosError('Network Error')],
    ['5xx', apiError(503)],
  ])(
    '%s przy odczycie sesji → logowanie, a następna nawigacja ponawia /auth/me',
    async (_label, error) => {
      const session = freshSessionStore()
      const get = vi
        .spyOn(http, 'get')
        .mockRejectedValueOnce(error)
        .mockResolvedValueOnce({ data: createMockSession() })

      const router = await createTestRouter('/documents')
      expect(router.currentRoute.value.name).toBe('login')
      expect(router.currentRoute.value.query.reason).toBeUndefined()
      expect(session.loadFailed).toBe(true)
      expect(session.loaded).toBe(false)

      await router.push('/documents')

      expect(get).toHaveBeenCalledTimes(2)
      expect(session.loadFailed).toBe(false)
      expect(router.currentRoute.value.name).toBe('documents')
    },
  )

  it('401 przy odczycie sesji jest zapamiętany (bez ponawiania /auth/me)', async () => {
    freshSessionStore()
    const get = vi.spyOn(http, 'get').mockRejectedValue(apiError(401, 'not_authenticated'))

    const router = await createTestRouter('/documents')
    await router.push('/my-center')

    expect(get).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.name).toBe('login')
  })

  it('w buildzie demo nie odpytuje backendu i zaczyna od ekranu logowania', async () => {
    vi.stubEnv('VITE_DEMO_MODE', 'true')
    freshSessionStore()
    const get = vi.spyOn(http, 'get')

    const router = await createTestRouter('/documents')

    expect(get).not.toHaveBeenCalled()
    expect(router.currentRoute.value.name).toBe('login')
  })
})

describe('installSessionExpiryHandler', () => {
  async function requestFailingWith(status: number, code: string, url = '/documents') {
    const adapter: AxiosAdapter = async (config) => {
      throw apiError(status, code, {}, config)
    }
    await http.request({ url, method: 'get', adapter }).catch(() => undefined)
    await flushPromises()
  }

  it.each(['session_expired', 'not_authenticated'])(
    '401 %s z API kończy sesję i przenosi na logowanie z powrotem na bieżącą stronę',
    async (code) => {
      const router = await createTestRouter('/documents?page=2')
      const uninstall = installSessionExpiryHandler(router)

      await requestFailingWith(401, code)
      uninstall()

      expect(useSessionStore().isAuthenticated).toBe(false)
      expect(router.currentRoute.value.name).toBe('login')
      expect(router.currentRoute.value.query).toEqual({
        redirect: '/documents?page=2',
        reason: SESSION_EXPIRED_REASON,
      })
    },
  )

  it.each([
    ['403 permission_denied', 403, 'permission_denied', '/documents'],
    ['401 invalid_credentials', 401, 'invalid_credentials', '/documents'],
    ['401 z /auth/logout', 401, 'session_expired', '/auth/logout'],
  ])('ignoruje %s', async (_label, status, code, url) => {
    const router = await createTestRouter('/documents')
    const uninstall = installSessionExpiryHandler(router)

    await requestFailingWith(status, code, url)
    uninstall()

    expect(useSessionStore().isAuthenticated).toBe(true)
    expect(router.currentRoute.value.name).toBe('documents')
  })
})
