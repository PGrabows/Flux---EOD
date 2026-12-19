/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  /**
   * `'true'` tylko w buildzie demo (`npm run build:demo`, plik `.env.demo`): hash router,
   * etykieta „Wersja demonstracyjna” i logowanie przykładowego użytkownika bez backendu
   * (`features/auth` – żadnych żądań `/api/auth/*`).
   */
  readonly VITE_DEMO_MODE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
