import { format, parseISO } from 'date-fns'

/**
 * Zegar „teraz” zgodny z serwerem: `asOf` (chwila odpowiedzi) + czas, jaki upłynął od
 * pobrania danych na zegarze klienta. Niezależny od ustawionej w komputerze daty/strefy.
 */
export function createErpServerClock(
  asOf: string,
  fetchedAtMs: number,
  clientNow: () => number = Date.now,
): () => Date {
  const serverMs = parseISO(asOf).getTime()
  return () => new Date(serverMs + Math.max(0, clientNow() - fetchedAtMs))
}

/** Lokalny dzień `yyyy-MM-dd` chwili (np. „dziś” serwera). */
export function toErpLocalDay(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}
