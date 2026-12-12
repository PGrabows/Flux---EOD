/** Locale porównań i zmiany wielkości liter przy wyszukiwaniu/sortowaniu tekstów. */
export const SEARCH_LOCALE = 'pl-PL'

/** Myślniki i łączniki Unicode U+2010–U+2015 (m.in. półpauza i pauza). */
const DASHES = /[‐-―]/g
const DIACRITICS = /\p{Diacritic}/gu
/** Ciągi białych znaków (także twarda spacja U+00A0) – scalane do jednej spacji. */
const WHITESPACE = /\s+/g

/**
 * Normalizuje tekst do wyszukiwania: bez znaków diakrytycznych (także „ł”), z ujednoliconymi
 * myślnikami, scalonymi białymi znakami, małymi literami i bez skrajnych spacji –
 * „Usług –  Nexora” → „uslug - nexora”.
 */
export function normalizeForSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(DIACRITICS, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .replace(DASHES, '-')
    .replace(WHITESPACE, ' ')
    .toLocaleLowerCase(SEARCH_LOCALE)
    .trim()
}

/** Fraza → znormalizowane słowa (puste – brak kryterium): „ Zaświadczenie  o” → [zaswiadczenie, o]. */
export function splitSearchTerms(value: string): string[] {
  const normalized = normalizeForSearch(value)
  return normalized ? normalized.split(' ') : []
}

/**
 * Czy każde słowo frazy występuje w którymś z pól (kolejność i sąsiedztwo słów bez znaczenia).
 * `terms` – wynik `splitSearchTerms`; pusta lista pasuje do wszystkiego.
 */
export function matchesSearchTerms(terms: readonly string[], fields: readonly string[]): boolean {
  if (terms.length === 0) return true
  const haystacks = fields.map(normalizeForSearch)
  return terms.every((term) => haystacks.some((haystack) => haystack.includes(term)))
}
