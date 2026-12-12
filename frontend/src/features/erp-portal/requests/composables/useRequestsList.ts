import { computed, type MaybeRefOrGetter, ref, toValue, watch } from 'vue'

import { getPageCount, getPaginationItems, paginate } from '@/lib/pagination'

import type { ErpRequestCategory, ErpRequestStatus } from '../../schemas'
import {
  DEFAULT_REQUEST_SORT,
  REQUEST_SORT_DEFAULT_DIRECTION,
  REQUESTS_PAGE_SIZE,
} from '../constants'
import type { RequestFilterCriteria, RequestRow, RequestSort, RequestSortKey } from '../types'
import { filterRequests, sortRequests } from '../utils'

function toggleItem<T>(list: readonly T[], item: T, checked: boolean): T[] {
  const without = list.filter((value) => value !== item)
  return checked ? [...without, item] : without
}

/** Stan listy wniosków po stronie klienta: wyszukiwanie, filtry, sortowanie i paginacja. */
export function useRequestsList(
  source: MaybeRefOrGetter<readonly RequestRow[]>,
  pageSize = REQUESTS_PAGE_SIZE,
) {
  const query = ref('')
  const filters = ref<RequestFilterCriteria>({ categories: [], statuses: [] })
  const sort = ref<RequestSort>({ ...DEFAULT_REQUEST_SORT })
  const page = ref(1)

  const sourceTotal = computed(() => toValue(source).length)
  const filtered = computed(() => filterRequests(toValue(source), query.value, filters.value))
  const sorted = computed(() => sortRequests(filtered.value, sort.value))
  const total = computed(() => sorted.value.length)
  const pageCount = computed(() => getPageCount(total.value, pageSize))
  const pageItems = computed(() => paginate(sorted.value, page.value, pageSize))
  const rangeStart = computed(() => (total.value === 0 ? 0 : (page.value - 1) * pageSize + 1))
  const rangeEnd = computed(() => Math.min(page.value * pageSize, total.value))
  const paginationItems = computed(() => getPaginationItems(page.value, pageCount.value))
  const activeFilterCount = computed(
    () => filters.value.categories.length + filters.value.statuses.length,
  )
  const hasCriteria = computed(() => activeFilterCount.value > 0 || query.value.trim() !== '')
  const canPrev = computed(() => page.value > 1)
  const canNext = computed(() => page.value < pageCount.value)

  function setCategory(category: ErpRequestCategory, checked: boolean) {
    filters.value = {
      ...filters.value,
      categories: toggleItem(filters.value.categories, category, checked),
    }
  }

  function setStatus(status: ErpRequestStatus, checked: boolean) {
    filters.value = {
      ...filters.value,
      statuses: toggleItem(filters.value.statuses, status, checked),
    }
  }

  function clearFilters() {
    filters.value = { categories: [], statuses: [] }
    query.value = ''
  }

  function setSort(next: RequestSort) {
    sort.value = { ...next }
  }

  /** Klik w nagłówek kolumny: ta sama kolumna – odwrócenie kierunku, inna – jej domyślny. */
  function toggleSort(key: RequestSortKey) {
    sort.value =
      sort.value.key === key
        ? { key, direction: sort.value.direction === 'desc' ? 'asc' : 'desc' }
        : { key, direction: REQUEST_SORT_DEFAULT_DIRECTION[key] }
  }

  /** Przechodzi na stronę (ułamki obcina, wartości spoza zakresu przycina, NaN/∞ ignoruje). */
  function goToPage(target: number) {
    if (!Number.isFinite(target)) return
    page.value = Math.min(Math.max(1, Math.trunc(target)), pageCount.value)
  }

  // Zmiana kryteriów wraca na pierwszą stronę; zmiana danych tylko przycina numer strony.
  watch([query, filters, sort], () => {
    page.value = 1
  })
  watch(pageCount, (count) => {
    if (page.value > count) page.value = count
  })

  return {
    query,
    filters,
    sort,
    page,
    sourceTotal,
    total,
    pageCount,
    pageItems,
    rangeStart,
    rangeEnd,
    paginationItems,
    activeFilterCount,
    hasCriteria,
    canPrev,
    canNext,
    setCategory,
    setStatus,
    clearFilters,
    setSort,
    toggleSort,
    goToPage,
    nextPage: () => goToPage(page.value + 1),
    prevPage: () => goToPage(page.value - 1),
  }
}
