/**
 * Flagi funkcji aplikacji – wspólne źródło dla routera i nawigacji.
 *
 * Trasy są rejestrowane zawsze, z `meta.feature` i/lub `meta.permission`; wyłączoną
 * funkcję obsługuje guard UX routera (`@/router/access`) – renderuje „Nie znaleziono”.
 */
export interface NavFeatureFlags {
  budgets: boolean
}

export const navFeatureFlags: Readonly<NavFeatureFlags> = {
  // Widoki budżetów (lista i szczegóły) na danych demo – bez backendu (TODO Faza 3: API).
  budgets: true,
}
