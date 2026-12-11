import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import { createTestRouter } from '@/test/router'

import { fetchMyCenter } from '../api/myCenter'
import AttentionFilterChips from '../components/AttentionFilterChips.vue'
import AttentionItemRow from '../components/AttentionItemRow.vue'
import MyCenterEmptyState from '../components/MyCenterEmptyState.vue'
import MyCenterKpiCards from '../components/MyCenterKpiCards.vue'
import type { AttentionFilter, AttentionRow } from '../types'
import { getAttentionFilterOptions, getMyCenterKpis, toAttentionRows } from '../utils/attention'

async function demoRows(): Promise<AttentionRow[]> {
  const { items, asOf } = await fetchMyCenter()
  return toAttentionRows(items, asOf)
}

describe('AttentionFilterChips', () => {
  it('zaznacza aktywny chip i emituje wybór', async () => {
    const options = getAttentionFilterOptions(await demoRows())
    const wrapper = mount(AttentionFilterChips, {
      props: {
        options,
        modelValue: 'all' as AttentionFilter,
        'onUpdate:modelValue': (value: AttentionFilter) => wrapper.setProps({ modelValue: value }),
      },
    })

    const chips = wrapper.findAll('[data-testid="my-center-filter"]')
    expect(chips).toHaveLength(7)
    expect(chips[0]!.attributes('aria-pressed')).toBe('true')
    expect(chips[2]!.text()).toContain('Dekretacje')
    expect(chips[2]!.text()).toContain('2')

    await chips[2]!.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['decree'])
    expect(chips[2]!.attributes('aria-pressed')).toBe('true')
    expect(chips[0]!.attributes('aria-pressed')).toBe('false')
  })
})

describe('AttentionItemRow', () => {
  it('pokazuje treść, oznaczenie nieprzeczytanych i emituje otwarcie', async () => {
    const [row] = await demoRows()
    const wrapper = mount(AttentionItemRow, { props: { row: row! } })

    expect(wrapper.attributes('data-unread')).toBe('true')
    expect(wrapper.get('h3').text()).toBe('Nieprzeczytane: Faktura FV/11/2026/0512')
    expect(wrapper.text()).toContain('Wymaga dekretacji i przypisania budżetu.')
    expect(wrapper.text()).toContain('Dekretacja')
    const time = wrapper.get('[data-testid="attention-time"]')
    expect(time.text()).toBe('Dziś')
    expect(time.attributes('datetime')).toBe('2026-11-18')
    expect(time.classes()).toContain('text-eod-status-rejected-foreground')

    const button = wrapper.get('button')
    expect(button.attributes('aria-label')).toBe('Otwórz dokument Faktura FV/11/2026/0512')
    await button.trigger('click')
    expect(wrapper.emitted('open')?.[0]).toEqual([row])
  })

  it('przeczytana sprawa ma przezroczystą kropkę i zwykłą ramkę', async () => {
    const rows = await demoRows()
    const wrapper = mount(AttentionItemRow, { props: { row: rows[4]! } })

    expect(wrapper.attributes('data-unread')).toBeUndefined()
    expect(wrapper.classes()).toContain('border-eod-border')
    expect(wrapper.get('[data-testid="attention-unread-dot"]').classes()).toContain(
      'bg-transparent',
    )
    expect(wrapper.get('h3').text()).toBe('Umowa o świadczenie usług – Nexora')
  })
})

describe('MyCenterKpiCards', () => {
  it('pokazuje wartości i podpisy wyliczone z danych', async () => {
    const wrapper = mount(MyCenterKpiCards, { props: { kpis: getMyCenterKpis(await demoRows()) } })
    const values = wrapper.findAll('[data-testid="my-center-kpi-value"]').map((el) => el.text())
    expect(values).toEqual(['8', '3', '1', '1'])
    expect(wrapper.get('[data-testid="my-center-kpi-total"]').text()).toContain(
      'dokumentów i spraw',
    )
    expect(wrapper.get('[data-testid="my-center-kpi-substitutions"]').text()).toContain(
      'za Martę Wiśniewską',
    )
    expect(
      wrapper
        .get('[data-testid="my-center-kpi-urgent"] [data-testid="my-center-kpi-value"]')
        .classes(),
    ).toContain('text-eod-status-rejected-foreground')
  })
})

describe('MyCenterEmptyState', () => {
  it('stan pusty linkuje do dokumentów', async () => {
    const router = await createTestRouter('/my-center')
    const wrapper = mount(MyCenterEmptyState, {
      props: { variant: 'empty' },
      global: { plugins: [router] },
    })
    expect(wrapper.text()).toContain('Wszystko pod kontrolą')
    const link = wrapper.get('a')
    expect(link.text()).toBe('Przejdź do dokumentów')
    expect(link.attributes('href')).toBe('/documents')
  })

  it('brak wyników pozwala wyczyścić filtry', async () => {
    const wrapper = mount(MyCenterEmptyState, { props: { variant: 'no-results' } })
    expect(wrapper.text()).toContain('Brak spraw spełniających kryteria')
    await wrapper.get('button').trigger('click')
    expect(wrapper.emitted('clear')).toHaveLength(1)
  })
})
