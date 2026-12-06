import { describe, expect, it } from 'vitest'
import { ref } from 'vue'

import { fetchMyCenter } from '../api/myCenter'
import { useMyCenterList } from '../composables/useMyCenterList'
import type { MyCenterResponse } from '../types'

describe('useMyCenterList', () => {
  it('filtr i wyszukiwanie zawężają listę, ale nie KPI ani liczniki chipów', async () => {
    const source = ref<MyCenterResponse | undefined>(await fetchMyCenter())
    const list = useMyCenterList(source)

    expect(list.sections.value.urgent).toHaveLength(3)
    expect(list.sections.value.other).toHaveLength(5)
    expect(list.hasActiveCriteria.value).toBe(false)

    list.filter.value = 'completion'
    expect(list.sections.value.urgent.map((row) => row.id)).toEqual(['att-002'])
    expect(list.sections.value.other.map((row) => row.id)).toEqual(['att-008'])
    expect(list.hasActiveCriteria.value).toBe(true)

    list.query.value = 'aneks'
    expect(list.filtered.value.map((row) => row.id)).toEqual(['att-008'])
    expect(list.sections.value.urgent).toEqual([])

    expect(list.kpis.value.total).toBe(8)
    expect(list.filterOptions.value[0]!.count).toBe(8)

    list.resetCriteria()
    expect(list.filter.value).toBe('all')
    expect(list.query.value).toBe('')
    expect(list.filtered.value).toHaveLength(8)
  })

  it('brak danych lub brak spraw – stan pusty', async () => {
    const source = ref<MyCenterResponse | undefined>(undefined)
    const list = useMyCenterList(source)
    expect(list.isEmpty.value).toBe(true)

    source.value = await fetchMyCenter()
    expect(list.isEmpty.value).toBe(false)

    source.value = { ...source.value, items: [] }
    expect(list.isEmpty.value).toBe(true)
    expect(list.kpis.value.total).toBe(0)
  })
})
