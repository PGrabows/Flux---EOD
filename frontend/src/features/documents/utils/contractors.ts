import { formatNip } from './format'

/** Pozycja słownika kontrahentów. */
export interface ContractorEntry {
  id: string
  name: string
  nip: string | null
  /** Tekst pola w formularzu – niepowtarzalny, bo dwie firmy mogą mieć tę samą nazwę. */
  label: string
}

export function toContractorEntry({
  id,
  name,
  nip,
}: Omit<ContractorEntry, 'label'>): ContractorEntry {
  return { id, name, nip, label: nip === null ? name : `${name} · NIP ${formatNip(nip)}` }
}

const NIP_WEIGHTS = [6, 5, 7, 2, 3, 4, 5, 6, 7]

/** NIP bez spacji, myślników i przedrostka „PL”. */
export function normalizeNip(value: string): string {
  return value.replace(/[\s\-\u2010-\u2015]/g, '').replace(/^PL/i, '')
}

/** 10 cyfr z poprawną cyfrą kontrolną – ta sama reguła co na serwerze. */
export function isValidNip(nip: string): boolean {
  if (!/^\d{10}$/.test(nip) || nip === '0'.repeat(10)) return false
  const sum = NIP_WEIGHTS.reduce((total, weight, index) => total + weight * Number(nip[index]), 0)
  return sum % 11 === Number(nip[9])
}

/** Kontrahent dla wpisanego tekstu: etykieta, NIP albo nazwa, jeśli wskazuje jedną firmę. */
export function findContractor(
  contractors: readonly ContractorEntry[],
  text: string,
): ContractorEntry | undefined {
  const query = text.trim().toLocaleLowerCase('pl')
  if (query === '') return undefined
  const exact = contractors.find(({ label }) => label.toLocaleLowerCase('pl') === query)
  if (exact) return exact
  const nip = normalizeNip(query)
  const matching = contractors.filter(
    (entry) => entry.name.toLocaleLowerCase('pl') === query || entry.nip === nip,
  )
  return matching.length === 1 ? matching[0] : undefined
}
