import { createSharedComposable, useColorMode } from '@vueuse/core'

export type ThemeMode = 'light' | 'dark' | 'auto'

/**
 * Motyw aplikacji: jasny, ciemny lub zgodny z systemem (`auto`).
 * Singleton (`createSharedComposable`): wszyscy konsumenci (App.vue, ThemeToggle) dzielą jedną
 * instancję `useColorMode`, więc klasa `.dark` i nasłuch zmian motywu systemowego są tylko raz.
 */
export const useTheme = createSharedComposable(() =>
  useColorMode({ storageKey: 'fluxis-theme', initialValue: 'auto' }),
)
