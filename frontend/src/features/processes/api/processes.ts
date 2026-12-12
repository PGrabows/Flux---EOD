import { useQuery } from '@tanstack/vue-query'

import { shouldRetryQuery } from '@/api/retry'

import rawProcesses from '../mocks/processes.json'
import { processListSchema } from '../schemas'
import type { ProcessListResponse } from '../types'

export const processesQueryKey = ['processes', 'list'] as const

/**
 * Procesy akceptacji dokumentów – dane demo walidowane schematem (źródło traktujemy
 * jako niezaufane). Definicje procesów są widoczne dla wszystkich użytkowników.
 *
 * TODO(Faza 3): zastąpić lokalny JSON wywołaniem API (`http.get('/processes')`).
 * TODO(RBAC): RBAC Matrix nie definiuje uprawnienia do podglądu definicji procesów –
 * dostęp i zakres liczników `activeDocuments` (wszystkie dokumenty vs. widoczne dla
 * użytkownika) musi rozstrzygnąć i egzekwować backend w Fazie 3.
 */
export async function fetchProcesses(): Promise<ProcessListResponse> {
  return processListSchema.parse(rawProcesses)
}

export function useProcessesQuery() {
  return useQuery({
    queryKey: processesQueryKey,
    queryFn: fetchProcesses,
    retry: shouldRetryQuery,
  })
}
