import { computed, type WritableComputedRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import type { DocumentTab } from '../types'
import { parseDocumentTab } from '../utils/documentDetails'

/**
 * Aktywna zakładka szczegółów dokumentu w parametrze `?tab=` (link do zakładki można
 * udostępnić). Zmiana zakładki podmienia wpis historii (`router.replace`) i zachowuje
 * pozostałe parametry zapytania.
 */
export function useDocumentTab(): WritableComputedRef<DocumentTab> {
  const route = useRoute()
  const router = useRouter()

  return computed<DocumentTab>({
    get: () => parseDocumentTab(route.query.tab),
    set: (tab) => {
      if (tab === parseDocumentTab(route.query.tab) && route.query.tab === tab) return
      void router.replace({ query: { ...route.query, tab } })
    },
  })
}
