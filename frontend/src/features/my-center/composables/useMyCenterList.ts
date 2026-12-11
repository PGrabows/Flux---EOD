import { computed, type MaybeRefOrGetter, ref, toValue } from 'vue'

import type { AttentionFilter, MyCenterResponse } from '../types'
import {
  filterAttentionRowsByType,
  getAttentionFilterOptions,
  getMyCenterKpis,
  searchAttentionRows,
  splitAttentionSections,
  toAttentionRows,
} from '../utils/attention'

/**
 * Stan listy „Moje centrum” po stronie klienta: wiersze, KPI, filtr typu i wyszukiwanie.
 * KPI i liczniki chipów liczone są ze wszystkich spraw – filtr i fraza zawężają tylko listę.
 */
export function useMyCenterList(source: MaybeRefOrGetter<MyCenterResponse | undefined>) {
  const query = ref('')
  const filter = ref<AttentionFilter>('all')

  const rows = computed(() => {
    const data = toValue(source)
    return data ? toAttentionRows(data.items, data.asOf) : []
  })

  const kpis = computed(() => getMyCenterKpis(rows.value))
  const filterOptions = computed(() => getAttentionFilterOptions(rows.value))
  const filtered = computed(() =>
    searchAttentionRows(filterAttentionRowsByType(rows.value, filter.value), query.value),
  )
  const sections = computed(() => splitAttentionSections(filtered.value))

  /** Brak jakichkolwiek spraw – stan „Wszystko pod kontrolą”. */
  const isEmpty = computed(() => rows.value.length === 0)
  const hasActiveCriteria = computed(() => filter.value !== 'all' || query.value.trim() !== '')

  function resetCriteria() {
    query.value = ''
    filter.value = 'all'
  }

  return {
    query,
    filter,
    rows,
    kpis,
    filterOptions,
    filtered,
    sections,
    isEmpty,
    hasActiveCriteria,
    resetCriteria,
  }
}
