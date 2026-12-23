import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'

import { apiError } from '@/test/http'

import { useDocumentList } from '../composables/useDocumentList'
import { createEmptyFilterCriteria } from '../constants'
import type { DocumentListItem, DocumentStatus } from '../types'
import { mockDocumentsServer } from './documentsServer'
import { makeDocument, makeDocuments } from './fixtures'

let unmount: (() => void) | undefined

async function setup(documents: DocumentListItem[]) {
  const source = { documents }
  const server = mockDocumentsServer(source)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  let list!: ReturnType<typeof useDocumentList>
  const wrapper = mount(
    defineComponent({
      setup() {
        list = useDocumentList()
        return () => null
      },
    }),
    { global: { plugins: [[VueQueryPlugin, { queryClient }]] } },
  )
  unmount = () => wrapper.unmount()
  await flushPromises()
  return { list, source, queryClient, ...server }
}

afterEach(() => {
  unmount?.()
  vi.restoreAllMocks()
})

const titles = (items: readonly DocumentListItem[]) => items.map((item) => item.title)

describe('useDocumentList', () => {
  it('domyślnie prosi o najnowsze i pokazuje pierwszą stronę', async () => {
    const documents = makeDocuments(12)
    const { list, requests } = await setup([...documents].reverse())

    expect(requests).toEqual(['/documents?sort=modifiedAt&order=desc&limit=5&offset=0'])
    expect(list.total.value).toBe(12)
    expect(list.pageCount.value).toBe(3)
    expect(titles(list.pageItems.value)).toEqual(titles(documents.slice(0, 5)))
    expect(list.rangeStart.value).toBe(1)
    expect(list.rangeEnd.value).toBe(5)
    expect(list.canPrev.value).toBe(false)
    expect(list.canNext.value).toBe(true)
  })

  it('nawigacja po stronach jest ograniczona do zakresu', async () => {
    const { list, requests } = await setup(makeDocuments(12))

    list.nextPage()
    list.nextPage()
    list.nextPage()
    await flushPromises()
    expect(list.page.value).toBe(3)
    expect(requests.at(-1)).toContain('offset=10')
    expect(list.pageItems.value).toHaveLength(2)
    expect(list.rangeStart.value).toBe(11)
    expect(list.rangeEnd.value).toBe(12)
    expect(list.canNext.value).toBe(false)

    list.goToPage(-4)
    expect(list.page.value).toBe(1)
    list.prevPage()
    expect(list.page.value).toBe(1)
  })

  it('goToPage obcina ułamki i ignoruje NaN oraz nieskończoność', async () => {
    const { list } = await setup(makeDocuments(12))

    list.goToPage(2.7)
    expect(list.page.value).toBe(2)
    for (const target of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      list.goToPage(target)
      expect(list.page.value).toBe(2)
    }
  })

  it('do czasu odpowiedzi zostają poprzednie wiersze', async () => {
    const documents = makeDocuments(12)
    const { list } = await setup(documents)

    list.nextPage()
    await Promise.resolve()
    expect(list.isPending.value).toBe(false)
    expect(titles(list.pageItems.value)).toEqual(titles(documents.slice(0, 5)))

    await flushPromises()
    expect(list.isUpdating.value).toBe(false)
    expect(titles(list.pageItems.value)).toEqual(titles(documents.slice(5, 10)))
  })

  it('zmiana sortowania wraca na pierwszą stronę jednym żądaniem', async () => {
    const { list, requests } = await setup(makeDocuments(12))
    list.goToPage(3)
    await flushPromises()
    requests.length = 0

    list.toggleSortDirection()
    await flushPromises()

    expect(list.sortDirection.value).toBe('asc')
    expect(list.page.value).toBe(1)
    expect(requests).toEqual(['/documents?sort=modifiedAt&order=asc&limit=5&offset=0'])
  })

  it('pisanie wysyła jedno żądanie po przerwie i wraca na pierwszą stronę', async () => {
    const { list, requests } = await setup(makeDocuments(12))
    list.goToPage(2)
    await flushPromises()
    requests.length = 0

    for (const text of ['t', 'te', ' testowy ']) {
      list.query.value = text
      await flushPromises()
    }
    expect(requests).toEqual([])

    await vi.waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0]).toContain('q=testowy&')
    expect(list.page.value).toBe(1)
  })

  it('applyFilters stosuje kopię kryteriów i wraca na pierwszą stronę', async () => {
    const { list, requests } = await setup([
      ...makeDocuments(11),
      makeDocument({ status: 'rejected', type: 'invoice', subtype: 'vat' }),
    ])
    list.goToPage(2)

    const statuses: DocumentStatus[] = ['rejected']
    const criteria = { ...createEmptyFilterCriteria(), statuses }
    list.applyFilters(criteria)
    await flushPromises()

    expect(list.page.value).toBe(1)
    expect(requests.at(-1)).toContain('status=rejected')
    expect(list.total.value).toBe(1)
    expect(list.filters.value).not.toBe(criteria)
    statuses.push('draft')
    expect(list.filters.value.statuses).toEqual(['rejected'])
  })

  it('applyFilters ignoruje niepoprawne kryteria i ostrzega w DEV', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { list } = await setup(makeDocuments(3))
    list.applyFilters({ ...createEmptyFilterCriteria(), statuses: ['draft'] })

    list.applyFilters({ ...createEmptyFilterCriteria(), valueMin: 10, valueMax: 1 })
    list.applyFilters({ ...createEmptyFilterCriteria(), subtype: 'vat' })
    list.applyFilters({ ...createEmptyFilterCriteria(), valueMin: Number.POSITIVE_INFINITY })

    expect(list.filters.value.statuses).toEqual(['draft'])
    expect(warn).toHaveBeenCalledTimes(3)
  })

  it('buduje chipy aktywnych filtrów i pozwala je usuwać', async () => {
    const { list } = await setup([
      makeDocument({ status: 'in-approval', type: 'invoice', subtype: 'vat' }),
      makeDocument({ status: 'approved', type: 'contract' }),
    ])

    list.applyFilters({
      ...createEmptyFilterCriteria(),
      statuses: ['in-approval'],
      type: 'invoice',
      subtype: 'vat',
    })
    await flushPromises()
    expect(list.activeFilters.value.map((filter) => filter.label)).toEqual([
      'Status: W akceptacji',
      'Rodzaj: Faktura',
      'Podtyp: VAT',
    ])
    expect(list.activeFilterCount.value).toBe(3)
    expect(list.hasActiveFilters.value).toBe(true)
    expect(list.total.value).toBe(1)

    list.removeFilter(list.activeFilters.value[0]!)
    expect(list.filters.value.statuses).toEqual([])
    expect(list.activeFilterCount.value).toBe(2)

    // Usunięcie rodzaju zdejmuje też podtyp.
    list.removeFilter(list.activeFilters.value.find((filter) => filter.kind === 'type')!)
    await flushPromises()
    expect(list.activeFilterCount.value).toBe(0)
    expect(list.hasActiveFilters.value).toBe(false)
    expect(list.total.value).toBe(2)
  })

  it('clearFilters od razu czyści filtry i frazę wyszukiwania', async () => {
    const { list } = await setup([makeDocument({ title: 'Umowa najmu' })])

    list.query.value = 'nie ma takiego'
    await vi.waitFor(() => expect(list.isEmpty.value).toBe(true))
    expect(list.hasActiveFilters.value).toBe(true)
    expect(list.activeFilters.value).toEqual([])
    expect(list.rangeStart.value).toBe(0)
    expect(list.rangeEnd.value).toBe(0)

    list.clearFilters()
    await flushPromises()
    expect(list.query.value).toBe('')
    expect(list.filters.value).toEqual(createEmptyFilterCriteria())
    expect(list.isEmpty.value).toBe(false)
  })

  it('przechodzi na ostatnią istniejącą stronę, gdy dokumentów ubyło', async () => {
    const { list, source, queryClient } = await setup(makeDocuments(12))
    list.goToPage(3)
    await flushPromises()

    source.documents = makeDocuments(6)
    await queryClient.invalidateQueries()
    await flushPromises()

    expect(list.page.value).toBe(2)
    expect(list.pageItems.value).toHaveLength(1)
  })

  it('błąd nowych kryteriów nie zmienia strony ani kryteriów i pozwala ponowić', async () => {
    const { list, get } = await setup(makeDocuments(12))
    get.mockRejectedValueOnce(apiError(422, 'validation_error'))

    list.goToPage(3)
    await flushPromises()
    expect(list.isError.value).toBe(true)
    expect(list.total.value).toBeUndefined()
    expect(list.page.value).toBe(3)

    await list.refetch()
    expect(list.isError.value).toBe(false)
    expect(list.pageItems.value).toHaveLength(2)
  })
})
