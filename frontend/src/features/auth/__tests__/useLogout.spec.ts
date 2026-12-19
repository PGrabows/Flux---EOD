import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'

import { http } from '@/api/http'
import { useLogout, useSessionStore } from '@/features/auth'
import { apiError } from '@/test/http'
import { createTestRouter } from '@/test/router'

// Ekran logowania nie jest tu renderowany – lekki zamiennik leniwego widoku.
vi.mock('@/views/LoginView.vue', () => ({ default: { render: () => null } }))

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
  // Po odmontowaniu ostatniej aplikacji router wraca do START_LOCATION – asercje przed tym.
  wrapper?.unmount()
  wrapper = undefined
  vi.restoreAllMocks()
})

async function runLogout(queryClient = new QueryClient()) {
  const router = await createTestRouter('/erp-portal/requests')
  let logout: (() => Promise<void>) | undefined
  const Harness = defineComponent({
    setup() {
      logout = useLogout().logout
      return () => null
    },
  })
  wrapper = mount(Harness, { global: { plugins: [router, [VueQueryPlugin, { queryClient }]] } })

  await logout!()
  await flushPromises()
  return router
}

describe('useLogout', () => {
  it('wywołuje POST /auth/logout, czyści sesję i przenosi na ekran logowania', async () => {
    const post = vi.spyOn(http, 'post').mockResolvedValueOnce({ status: 204, data: null })

    const queryClient = new QueryClient()
    queryClient.setQueryData(['documents'], ['dane poprzedniego użytkownika'])

    const router = await runLogout(queryClient)

    expect(queryClient.getQueryData(['documents'])).toBeUndefined()
    expect(post).toHaveBeenCalledWith('/auth/logout')
    expect(useSessionStore().isAuthenticated).toBe(false)
    expect(router.currentRoute.value.name).toBe('login')
  })

  it('kończy sesję lokalnie także, gdy serwer zwróci 401 (sesja już wygasła)', async () => {
    vi.spyOn(http, 'post').mockRejectedValueOnce(apiError(401, 'session_expired'))

    const router = await runLogout()

    expect(useSessionStore().isAuthenticated).toBe(false)
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.reason).toBeUndefined()
  })

  it('w buildzie demo nie wysyła żądania do backendu', async () => {
    vi.stubEnv('VITE_DEMO_MODE', 'true')
    const post = vi.spyOn(http, 'post')

    const router = await runLogout()

    expect(post).not.toHaveBeenCalled()
    expect(router.currentRoute.value.name).toBe('login')
  })
})
