import { computed, type MaybeRefOrGetter, ref, toValue, watch } from 'vue'
import { type LocationQuery, useRoute, useRouter } from 'vue-router'

import { DEFAULT_REQUEST_CATALOG_FILTER } from '../constants'
import type { RequestCatalogFilter, RequestCatalogItem } from '../types'
import { filterRequestCatalog, groupRequestCatalog, parseRequestCatalogFilter } from '../utils'

/**
 * Stan katalogu „Nowy wniosek”: wyszukiwanie (lokalnie) i chip kategorii w `?category=`
 * (link do przefiltrowanego katalogu można udostępnić; „Wszystkie” – bez parametru). Zmiana
 * chipu podmienia wpis historii (`router.replace`) i zachowuje pozostałe parametry; nieznana
 * wartość `?category=` jest od razu usuwana z adresu.
 */
export function useRequestCatalog(source: MaybeRefOrGetter<readonly RequestCatalogItem[]>) {
  const route = useRoute()
  const router = useRouter()

  const query = ref('')

  const filter = computed<RequestCatalogFilter>({
    get: () => parseRequestCatalogFilter(route.query.category),
    set: (value) => {
      const next: LocationQuery = { ...route.query }
      if (value === DEFAULT_REQUEST_CATALOG_FILTER) delete next.category
      else next.category = value
      if (next.category === route.query.category) return
      void router.replace({ query: next })
    },
  })

  // Nieznany (lub domyślny) `?category=` – porządkuje adres, zachowując inne parametry.
  watch(
    () => route.query.category,
    (raw) => {
      if (raw === undefined || parseRequestCatalogFilter(raw) !== DEFAULT_REQUEST_CATALOG_FILTER) {
        return
      }
      const next: LocationQuery = { ...route.query }
      delete next.category
      void router.replace({ query: next })
    },
    { immediate: true },
  )

  const groups = computed(() =>
    groupRequestCatalog(filterRequestCatalog(toValue(source), query.value, filter.value)),
  )
  const hasCriteria = computed(
    () => filter.value !== DEFAULT_REQUEST_CATALOG_FILTER || query.value.trim() !== '',
  )

  function clearFilters() {
    query.value = ''
    filter.value = DEFAULT_REQUEST_CATALOG_FILTER
  }

  return { query, filter, groups, hasCriteria, clearFilters }
}
