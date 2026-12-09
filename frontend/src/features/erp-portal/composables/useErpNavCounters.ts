import { readonly, ref } from 'vue'

import type { ErpNavCounters } from '../types'

/**
 * Liczniki przy zakładkach Portalu ERP (np. oczekujące wnioski).
 *
 * TODO: zastąpić mock zapytaniem TanStack Query do endpointu z licznikami portalu ERP,
 * gdy backend go udostępni.
 */
export function useErpNavCounters() {
  const counters = ref<ErpNavCounters>({ requests: 2 })

  return { counters: readonly(counters) }
}
