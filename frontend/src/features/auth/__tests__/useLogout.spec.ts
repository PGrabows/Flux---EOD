import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'

import { useLogout } from '@/features/auth'
import { createTestRouter } from '@/test/router'

// Ekran logowania nie jest tu renderowany – lekki zamiennik leniwego widoku.
vi.mock('@/views/LoginView.vue', () => ({ default: { render: () => null } }))

describe('useLogout', () => {
  it('przenosi na ekran logowania', async () => {
    const router = await createTestRouter('/erp-portal/requests')
    let logout: (() => Promise<void>) | undefined
    const Harness = defineComponent({
      setup() {
        logout = useLogout().logout
        return () => null
      },
    })
    const wrapper = mount(Harness, { global: { plugins: [router] } })

    await logout!()
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('login')
    wrapper.unmount()
  })
})
