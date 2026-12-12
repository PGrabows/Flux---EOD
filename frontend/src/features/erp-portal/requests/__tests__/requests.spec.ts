import { describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'

import { getPaginationItems } from '@/lib/pagination'

import rawRequests from '../mocks/requests.json'
import { fetchErpRequests } from '../api'
import { useRequestsList } from '../composables/useRequestsList'
import { requestsDataSchema, requestSubjectSchema } from '../schemas'
import type { RequestRow } from '../types'
import {
  filterRequests,
  formatRequestCount,
  parseRequestSortValue,
  sortRequests,
  toRequestRows,
} from '../utils'

async function demoRows(): Promise<RequestRow[]> {
  return toRequestRows(await fetchErpRequests())
}

const noFilters = { categories: [], statuses: [] }

describe('Wnioski ERP – dane demo', () => {
  it('38 wniosków, pierwsze 5 jak w Figmie', async () => {
    const rows = await demoRows()
    expect(rows).toHaveLength(38)
    expect(
      rows
        .slice(0, 5)
        .map((r) => [
          r.title,
          r.number,
          r.categoryLabel,
          r.subjectTitle,
          r.subjectDetail,
          r.updatedDate,
          r.updatedTime,
          r.statusLabel,
        ]),
    ).toEqual([
      [
        'Wniosek urlopowy',
        'WNI-2026-00412',
        'Urlop',
        '3–9 gru 2026',
        '5 dni roboczych',
        '10 lis 2026',
        '08:41',
        'Do akceptacji',
      ],
      [
        'Zmiana danych osobowych',
        'KAD-2026-00231',
        'Dane osobowe',
        'Adres zamieszkania',
        '2 pola do zmiany',
        '6 lis 2026',
        '14:20',
        'Zaakceptowany',
      ],
      [
        'Powiadomienie osoby bliskiej',
        'KAD-2026-00238',
        'Kadry',
        'Kontakt awaryjny',
        '1 osoba',
        '5 lis 2026',
        '09:05',
        'Wersja robocza',
      ],
      [
        'Alert BHP – śliska podłoga',
        'BHP-2026-00057',
        'BHP',
        'Hala B',
        'Priorytet wysoki',
        '3 lis 2026',
        '11:37',
        'W realizacji',
      ],
      [
        'IdeaBox – usprawnienie zamówień',
        'IDEA-2026-00019',
        'IdeaBox',
        'Zamówienia wewn.',
        'Nowy pomysł',
        '29 paź 2026',
        '16:12',
        'Odrzucony',
      ],
    ])
  })

  it('kolor statusu z enuma (ERP_REQUEST_STATUS_TONES)', async () => {
    const rows = await demoRows()
    expect(rows.slice(0, 5).map((r) => r.statusTone)).toEqual([
      'amber',
      'green',
      'neutral',
      'amber',
      'red',
    ])
  })

  it('domyślne sortowanie (od najnowszych) zachowuje kolejność z Figmy', async () => {
    const rows = await demoRows()
    const sorted = sortRequests(rows, { key: 'updatedAt', direction: 'desc' })
    expect(sorted.map((r) => r.id)).toEqual(rows.map((r) => r.id))
  })

  it('odmienia licznik wniosków', () => {
    expect(formatRequestCount(38)).toBe('38 wniosków')
    expect(formatRequestCount(1)).toBe('1 wniosek')
    expect(formatRequestCount(3)).toBe('3 wnioski')
    expect(formatRequestCount(0)).toBe('0 wniosków')
  })
})

describe('Wnioski ERP – schemat', () => {
  const valid = rawRequests.requests[0]!

  it('odrzuca okres z końcem przed początkiem', () => {
    expect(
      requestSubjectSchema.safeParse({
        kind: 'period',
        from: '2026-12-09',
        to: '2026-12-03',
        workdays: 5,
      }).success,
    ).toBe(false)
  })

  it('odrzuca niepoprawny numer, status i datę', () => {
    for (const patch of [
      { number: 'WNI-26-1' },
      { status: 'unknown' },
      { updatedAt: '10.11.2026' },
      { category: 'other' },
    ]) {
      expect(
        requestsDataSchema.safeParse({ asOf: rawRequests.asOf, requests: [{ ...valid, ...patch }] })
          .success,
      ).toBe(false)
    }
  })

  it('odrzuca zduplikowane identyfikatory', () => {
    expect(
      requestsDataSchema.safeParse({ asOf: rawRequests.asOf, requests: [valid, valid] }).success,
    ).toBe(false)
  })

  it('opis tekstowy bez dopisku – detail null', () => {
    const parsed = requestSubjectSchema.parse({ kind: 'text', title: 'Hala B' })
    expect(parsed).toEqual({ kind: 'text', title: 'Hala B', detail: null })
  })
})

describe('Wnioski ERP – filtrowanie, sortowanie, paginacja', () => {
  it('szuka po nazwie (bez diakrytyków) i numerze', async () => {
    const rows = await demoRows()
    expect(filterRequests(rows, 'sliska', noFilters).map((r) => r.number)).toEqual([
      'BHP-2026-00057',
    ])
    expect(filterRequests(rows, 'kad-2026-0023', noFilters).map((r) => r.number)).toEqual([
      'KAD-2026-00231',
      'KAD-2026-00238',
    ])
    expect(filterRequests(rows, '  ', noFilters)).toHaveLength(38)
  })

  it('kategorie i statusy: OR w grupie, AND między grupami', async () => {
    const rows = await demoRows()
    const leaveOrBhp = filterRequests(rows, '', { categories: ['leave', 'bhp'], statuses: [] })
    expect(leaveOrBhp.every((r) => r.category === 'leave' || r.category === 'bhp')).toBe(true)
    const rejectedLeave = filterRequests(rows, '', {
      categories: ['leave'],
      statuses: ['rejected'],
    })
    expect(rejectedLeave.map((r) => r.number)).toEqual([
      'WNI-2026-00394',
      'WNI-2026-00385',
      'WNI-2026-00379',
      'WNI-2026-00376',
    ])
  })

  it('sortuje po nazwie po polsku, remisy od najnowszych', async () => {
    const rows = await demoRows()
    const sorted = sortRequests(rows, { key: 'title', direction: 'asc' })
    expect(sorted[0]!.title).toBe('Alert BHP – brak oznakowania')
    const leaves = sorted.filter((r) => r.title === 'Wniosek urlopowy').map((r) => r.updatedAt)
    expect(leaves).toEqual([...leaves].sort().reverse())
    expect(sortRequests(rows, { key: 'updatedAt', direction: 'asc' })[0]!.number).toBe(
      'WNI-2026-00370',
    )
  })

  it('parsuje wartość menu sortowania', () => {
    expect(parseRequestSortValue('title:desc')).toEqual({ key: 'title', direction: 'desc' })
    expect(parseRequestSortValue('foo:asc')).toBeNull()
  })

  it('numery stron jak w Figmie', () => {
    expect(getPaginationItems(1, 8)).toEqual([1, 2, 3, 'ellipsis', 8])
    expect(getPaginationItems(5, 8)).toEqual([1, 'ellipsis', 4, 5, 6, 7, 8])
    expect(getPaginationItems(2, 3)).toEqual([1, 2, 3])
  })

  it('stan listy: zakres, strony, reset strony po zmianie kryteriów', async () => {
    const source = ref(await demoRows())
    const list = useRequestsList(source)

    expect([list.rangeStart.value, list.rangeEnd.value, list.total.value]).toEqual([1, 5, 38])
    expect(list.pageCount.value).toBe(8)
    list.goToPage(8)
    expect([list.rangeStart.value, list.rangeEnd.value]).toEqual([36, 38])
    expect(list.pageItems.value).toHaveLength(3)
    list.goToPage(99)
    expect(list.page.value).toBe(8)
    list.goToPage(Number.NaN)
    expect(list.page.value).toBe(8)

    list.setStatus('rejected', true)
    await Promise.resolve()
    expect(list.page.value).toBe(1)
    expect(list.activeFilterCount.value).toBe(1)
    expect(list.pageItems.value.every((r) => r.status === 'rejected')).toBe(true)

    list.toggleSort('title')
    expect(list.sort.value).toEqual({ key: 'title', direction: 'asc' })
    list.toggleSort('title')
    expect(list.sort.value).toEqual({ key: 'title', direction: 'desc' })

    list.query.value = 'nie ma takiego'
    await Promise.resolve()
    expect(list.total.value).toBe(0)
    expect([list.rangeStart.value, list.rangeEnd.value]).toEqual([0, 0])
    expect(list.hasCriteria.value).toBe(true)
    list.clearFilters()
    expect(list.total.value).toBe(38)
    expect(list.hasCriteria.value).toBe(false)
  })

  it('paginacja: zmniejszenie źródła przycina stronę, pusta lista 0–0, 5 wniosków = 1 strona', async () => {
    const all = await demoRows()
    const source = ref(all)
    const list = useRequestsList(source)

    list.goToPage(8)
    source.value = all.slice(0, 12)
    await nextTick()
    expect(list.pageCount.value).toBe(3)
    expect(list.page.value).toBe(3)
    expect([list.rangeStart.value, list.rangeEnd.value, list.total.value]).toEqual([11, 12, 12])

    source.value = []
    await nextTick()
    expect(list.page.value).toBe(1)
    expect(list.pageCount.value).toBe(1)
    expect([list.rangeStart.value, list.rangeEnd.value, list.total.value]).toEqual([0, 0, 0])
    expect(list.pageItems.value).toEqual([])
    expect([list.canPrev.value, list.canNext.value]).toEqual([false, false])

    source.value = all.slice(0, 5)
    await nextTick()
    expect(list.pageCount.value).toBe(1)
    expect(list.paginationItems.value).toEqual([1])
    expect([list.rangeStart.value, list.rangeEnd.value]).toEqual([1, 5])
    expect(list.canNext.value).toBe(false)
  })
})
