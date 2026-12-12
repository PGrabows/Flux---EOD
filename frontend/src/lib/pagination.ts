/*
 * Paginacja list po stronie klienta (lista dokumentów, lista wniosków Portalu ERP).
 * Strony numerowane od 1.
 */

/** Element paska stron: numer strony albo wielokropek w luce. */
export type PaginationItem = number | 'ellipsis'

/** Po ilu stronach zamiast wszystkich numerów pokazujemy wielokropek. */
const MAX_PLAIN_PAGES = 7

/** Liczba stron (co najmniej 1 – pusta lista to jedna, pusta strona). */
export function getPageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize))
}

/** Elementy strony `page` (numerowanej od 1). */
export function paginate<T>(items: readonly T[], page: number, pageSize: number): T[] {
  const start = (page - 1) * pageSize
  return items.slice(start, start + pageSize)
}

/**
 * Numery stron: do 7 stron wszystkie, dalej pierwsza, ostatnia i sąsiedzi bieżącej (na
 * skrajnych stronach – dwie kolejne/poprzednie), w lukach `'ellipsis'` – „1 2 3 … 8”. Luka
 * o jedną stronę jest wypełniana jej numerem – wielokropek w miejscu jednego przycisku nic
 * nie oszczędza.
 */
export function getPaginationItems(current: number, pageCount: number): PaginationItem[] {
  if (pageCount <= MAX_PLAIN_PAGES) {
    return Array.from({ length: pageCount }, (_, index) => index + 1)
  }

  const pages = new Set<number>([1, pageCount, current - 1, current, current + 1])
  if (current === 1) pages.add(3)
  if (current === pageCount) pages.add(pageCount - 2)

  const sorted = [...pages].filter((page) => page >= 1 && page <= pageCount).sort((a, b) => a - b)

  const items: PaginationItem[] = []
  let previous = 0
  for (const page of sorted) {
    if (page - previous === 2) items.push(previous + 1)
    else if (page - previous > 2) items.push('ellipsis')
    items.push(page)
    previous = page
  }
  return items
}
