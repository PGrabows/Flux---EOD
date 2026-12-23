import { useDebounceFn } from '@vueuse/core'
import { computed, ref, watch } from 'vue'

import { getPageCount, getPaginationItems } from '@/lib/pagination'

import { useDocumentsQuery } from '../api/documents'
import {
  copyFilterCriteria,
  createEmptyFilterCriteria,
  DOCUMENT_FILTER_DEBOUNCE_MS,
  DOCUMENTS_PAGE_SIZE,
} from '../constants'
import { documentFilterCriteriaSchema } from '../schemas'
import type { ActiveFilterChip, DocumentFilterCriteria, SortDirection } from '../types'
import { buildActiveFilterChips, removeChipFromCriteria } from '../utils/documentList'

/**
 * Stan listy dokumentów: wyszukiwanie, filtry, sortowanie i numer strony. Wyniki dla tych
 * kryteriów zwraca serwer (`useDocumentsQuery`).
 */
export function useDocumentList() {
  /** Tekst w polu wyszukiwania; do zapytania trafia `appliedQuery` po krótkiej przerwie. */
  const query = ref('')
  const appliedQuery = ref('')
  /** Zastosowane kryteria panelu filtrów – zawsze podmieniane w całości (nowy obiekt). */
  const filters = ref<DocumentFilterCriteria>(createEmptyFilterCriteria())
  const sortDirection = ref<SortDirection>('desc')
  const page = ref(1)

  const documents = useDocumentsQuery(() => ({
    filters: { ...filters.value, query: appliedQuery.value },
    sortDirection: sortDirection.value,
    page: page.value,
  }))

  /** `undefined`, dopóki liczba nie jest znana (pierwsze wczytanie, błąd nowych kryteriów). */
  const total = computed(() => documents.data.value?.total)
  const pageCount = computed(() => getPageCount(total.value ?? 0, DOCUMENTS_PAGE_SIZE))
  const pageItems = computed(() => documents.data.value?.items ?? [])
  const rangeStart = computed(() => (total.value ? (page.value - 1) * DOCUMENTS_PAGE_SIZE + 1 : 0))
  const rangeEnd = computed(() => Math.min(page.value * DOCUMENTS_PAGE_SIZE, total.value ?? 0))
  const paginationItems = computed(() => getPaginationItems(page.value, pageCount.value))

  const activeFilters = computed<ActiveFilterChip[]>(() => buildActiveFilterChips(filters.value))
  const activeFilterCount = computed(() => activeFilters.value.length)
  const hasActiveFilters = computed(
    () => activeFilters.value.length > 0 || appliedQuery.value !== '',
  )
  const isEmpty = computed(() => total.value === 0)
  /** Na ekranie są jeszcze wiersze poprzednich kryteriów. */
  const isUpdating = computed(() => documents.isPlaceholderData.value)
  const canPrev = computed(() => page.value > 1)
  const canNext = computed(() => page.value < pageCount.value)

  function applyQuery() {
    const next = query.value.trim()
    if (next === appliedQuery.value) return
    appliedQuery.value = next
    page.value = 1
  }
  watch(query, useDebounceFn(applyQuery, DOCUMENT_FILTER_DEBOUNCE_MS))

  /**
   * Stosuje kryteria z panelu filtrów (kopia – późniejsze zmiany szkicu nie wpływają na listę).
   * Niepoprawne kryteria są ignorowane – panel blokuje je wcześniej, to tylko zabezpieczenie.
   */
  function applyFilters(criteria: DocumentFilterCriteria) {
    const result = documentFilterCriteriaSchema.safeParse(criteria)
    if (!result.success) {
      if (import.meta.env.DEV) {
        console.warn('useDocumentList: pominięto niepoprawne kryteria filtrów', result.error.issues)
      }
      return
    }
    filters.value = copyFilterCriteria(result.data)
    page.value = 1
  }

  function removeFilter(filter: ActiveFilterChip) {
    filters.value = removeChipFromCriteria(filters.value, filter)
    page.value = 1
  }

  function clearFilters() {
    filters.value = createEmptyFilterCriteria()
    query.value = ''
    applyQuery()
    page.value = 1
  }

  function setSortDirection(direction: SortDirection) {
    sortDirection.value = direction
    page.value = 1
  }

  function toggleSortDirection() {
    setSortDirection(sortDirection.value === 'desc' ? 'asc' : 'desc')
  }

  /** Przechodzi na stronę (ułamki obcina, wartości spoza zakresu przycina, NaN/∞ ignoruje). */
  function goToPage(target: number) {
    if (!Number.isFinite(target)) return
    page.value = Math.min(Math.max(1, Math.trunc(target)), pageCount.value)
  }

  function nextPage() {
    goToPage(page.value + 1)
  }

  function prevPage() {
    goToPage(page.value - 1)
  }

  // Dokumentów ubyło, a wybrana strona już nie istnieje – ostatnia istniejąca strona.
  watch([total, isUpdating], ([count, updating]) => {
    if (count !== undefined && !updating && page.value > pageCount.value) {
      page.value = pageCount.value
    }
  })

  return {
    query,
    filters,
    sortDirection,
    page,
    total,
    pageCount,
    pageItems,
    rangeStart,
    rangeEnd,
    paginationItems,
    activeFilters,
    activeFilterCount,
    hasActiveFilters,
    isEmpty,
    isPending: documents.isPending,
    isError: computed(() => documents.isError.value && documents.data.value === undefined),
    isUpdating,
    refetch: documents.refetch,
    canPrev,
    canNext,
    applyFilters,
    removeFilter,
    clearFilters,
    setSortDirection,
    toggleSortDirection,
    goToPage,
    nextPage,
    prevPage,
  }
}
