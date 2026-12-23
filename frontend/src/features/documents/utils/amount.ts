import type { BudgetOption } from '../types'

/*
 * Czyste funkcje kwot: parsowanie pól tekstowych (filtry, formularz „Dodaj dokument”)
 * i wyliczenia pochodne formularza.
 * Kwoty pochodne wylicza serwer – klient tylko podgląda.
 */

/**
 * Kwota z pola liczbowego. Puste pole → `null` (brak granicy). Tekst, który nie jest liczbą
 * skończoną (np. „abc”, „1e400”), zwraca `NaN`/`Infinity` – walidacja pokaże błąd, zamiast
 * po cichu zgubić wpis. Wartości ujemne są przepuszczane z tego samego powodu.
 */
export function parseAmount(raw: string | number): number | null {
  if (typeof raw === 'number') return raw
  const trimmed = raw.trim().replace(',', '.')
  if (trimmed === '') return null
  return Number(trimmed)
}

/**
 * Kwota z pola tekstowego: „18 450,00” / „18450.5” → liczba. Puste → `null`, śmieci → `NaN`
 * (jak `parseAmount`, dodatkowo bez spacji/twardych spacji separatora tysięcy).
 */
export function parseFormAmount(raw: string): number | null {
  return parseAmount(raw.replace(/\s/g, ''))
}

export const roundMoney = (value: number) => Math.round(value * 100) / 100

/**
 * Brutto = netto × (1 + VAT/100); `null` przy niepoprawnych danych. Liczone w groszach, tak jak
 * na serwerze, żeby podgląd nie różnił się od zapisanej kwoty o grosz.
 */
export function calculateGross(net: number | null, vatRate: number): number | null {
  if (net === null || !Number.isFinite(net) || !Number.isFinite(vatRate)) return null
  return Math.floor((Math.round(net * 100) * (100 + vatRate) + 50) / 100) / 100
}

/** Pozostało z PO = wartość PO − brutto; `null`, gdy brakuje którejś kwoty. */
export function calculatePoRemaining(poAmount: number | null, gross: number | null): number | null {
  if (poAmount === null || gross === null || !Number.isFinite(poAmount)) return null
  return roundMoney(poAmount - gross)
}

export interface BudgetCheck {
  limit: number
  remaining: number
  /** Pozostanie po rejestracji; `null`, gdy brak brutto albo waluta inna niż PLN (P2). */
  after: number | null
  /** Brutto przekracza pozostałą kwotę (równość nie jest przekroczeniem). */
  exceeded: boolean
  exceededBy: number | null
}

/** Kontrola budżetu – tylko dla PLN (budżety są prowadzone w PLN). */
export function getBudgetCheck(
  gross: number | null,
  budget: Pick<BudgetOption, 'limit' | 'remaining'> | null,
  currency: string,
): BudgetCheck | null {
  if (budget === null) return null
  const { limit, remaining } = budget
  if (gross === null || currency !== 'PLN') {
    return { limit, remaining, after: null, exceeded: false, exceededBy: null }
  }
  const exceeded = gross > remaining
  return {
    limit,
    remaining,
    after: roundMoney(remaining - gross),
    exceeded,
    exceededBy: exceeded ? roundMoney(gross - remaining) : null,
  }
}
