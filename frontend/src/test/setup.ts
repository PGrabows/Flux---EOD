import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, vi } from 'vitest'

import { setCsrfToken } from '@/api/http'
import { createMockSession } from '@/features/auth/mocks/session'
import { useSessionStore } from '@/features/auth/stores/session'

// jsdom nie implementuje matchMedia – używają go useMediaQuery (sidebar) i motyw.
if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    })),
  })
}

// Komponenty Reka UI (np. Tooltip) korzystają z ResizeObserver.
if (!('ResizeObserver' in globalThis)) {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('ResizeObserver', ResizeObserverStub)
}

// Izolacja od lokalnego `.env*`. Testy potrzebujące innej wartości nadpisują ją własnym
// `vi.stubEnv` (uruchamianym później).
beforeEach(() => {
  vi.stubEnv('VITE_DEMO_MODE', 'false')
  // Świeża Pinia i domyślnie zalogowany użytkownik testowy (SysAdmin z mocka sesji). Testy
  // logowania, guarda i wygaśnięcia sesji czyszczą ją same (`useSessionStore().clear()`).
  setActivePinia(createPinia())
  useSessionStore().setSession(createMockSession())
})

afterEach(() => {
  vi.unstubAllEnvs()
  setCsrfToken(null)
  window.localStorage.clear()
  // Prymityw SidebarProvider zapisuje też własne ciasteczko stanu.
  document.cookie = 'sidebar_state=; path=/; max-age=0'
})
