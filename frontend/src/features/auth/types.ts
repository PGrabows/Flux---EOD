/** Zalogowany użytkownik w kształcie używanym przez UI (mapowany z `GET /api/auth/me`). */
export interface CurrentUser {
  id: string
  username: string
  fullName: string
  /** Adres e-mail (opcjonalny – np. w menu użytkownika Portalu ERP). */
  email?: string
  /** Nazwa roli do wyświetlenia (po polsku) – z mapowania kodów `roles` na etykiety. */
  roleLabel: string
  /** Kody ról z `docs/RBAC_Permissions_Matrix.md`, np. `SysAdmin`, `DocManager`. */
  roles: string[]
  /**
   * Kody uprawnień (suma uprawnień ról), np. `users:view`. Po stronie klienta tylko
   * do UX – autoryzacja zawsze na serwerze.
   */
  permissions: string[]
}
