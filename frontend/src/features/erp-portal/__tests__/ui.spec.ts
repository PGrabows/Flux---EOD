import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'

import { createTestRouter } from '@/test/router'

import {
  ErpBadge,
  ErpFieldGrid,
  ErpKpiGrid,
  ErpList,
  ErpListItem,
  ErpPageHeader,
  ErpPageSkeleton,
  ErpSectionCard,
  ErpStatList,
  ErpStatusBadge,
  ErpWeekChart,
  ErpWorkWeekCard,
} from '../components/ui'
import {
  ERP_CONTACT_STATUS_TONES,
  ERP_REQUEST_STATUS_LABELS,
  ERP_REQUEST_STATUS_TONES,
  ERP_WORK_TIME_STATUS_TONES,
} from '../constants'
import type { ErpWeekChartDay } from '../types'

const week: ErpWeekChartDay[] = [
  { date: '2026-11-09', label: 'Pn', minutes: 480, isToday: false },
  { date: '2026-11-10', label: 'Wt', minutes: 450, isToday: false },
  { date: '2026-11-11', label: 'Śr', minutes: null, note: 'Święto', isToday: false },
  { date: '2026-11-12', label: 'Cz', minutes: 360, isToday: true },
  { date: '2026-11-13', label: 'Pt', minutes: null, isToday: false },
]

describe('mapy statusów → kolor (enum, nie etykieta)', () => {
  it('wnioski i nieobecności (Figma)', () => {
    expect(ERP_REQUEST_STATUS_TONES).toEqual({
      draft: 'neutral',
      'awaiting-approval': 'amber',
      'in-progress': 'amber',
      approved: 'green',
      rejected: 'red',
    })
    expect(ERP_REQUEST_STATUS_LABELS['in-progress']).toBe('W realizacji')
  })

  it('czas pracy i kontakt awaryjny („Do aktualizacji” – bursztyn)', () => {
    expect(ERP_WORK_TIME_STATUS_TONES).toEqual({
      'in-progress': 'amber',
      'awaiting-approval': 'amber',
      approved: 'green',
      rejected: 'red',
    })
    expect(ERP_CONTACT_STATUS_TONES).toEqual({ current: 'green', outdated: 'amber' })
  })
})

describe('ErpStatusBadge', () => {
  it('kolor z propsa tone (nie z etykiety)', () => {
    const wrapper = mount(ErpStatusBadge, {
      props: { status: 'Zatwierdzony · +1 h', tone: 'green' },
    })
    expect(wrapper.text()).toBe('Zatwierdzony · +1 h')
    expect(wrapper.attributes('data-tone')).toBe('green')
  })

  it('wariant i rozmiar md', () => {
    const wrapper = mount(ErpStatusBadge, {
      props: { status: 'Nowy', tone: 'blue', size: 'md' },
    })
    expect(wrapper.attributes('data-tone')).toBe('blue')
    expect(wrapper.classes()).toContain('text-xs')
    expect(wrapper.classes()).toContain('bg-eod-primary-soft')
  })

  it('ErpBadge domyślnie neutralny chip 11 px', () => {
    const wrapper = mount(ErpBadge, { slots: { default: 'Urlop' } })
    expect(wrapper.attributes('data-tone')).toBe('neutral')
    expect(wrapper.classes()).toContain('bg-eod-neutral')
    expect(wrapper.classes()).toContain('text-[11px]')
  })
})

describe('ErpKpiGrid', () => {
  it('renderuje kafelki z etykietą, wartością, opisem i wariantem ikony', () => {
    const wrapper = mount(ErpKpiGrid, {
      props: {
        label: 'Podsumowanie',
        items: [
          {
            id: 'a',
            label: 'Dostępny urlop',
            value: '14 dni',
            description: 'z 26 dni',
            tone: 'blue',
          },
          { id: 'b', label: 'Wnioski w toku', value: '2', tone: 'amber' },
        ],
      },
    })
    expect(wrapper.get('ul').attributes('aria-label')).toBe('Podsumowanie')
    const cards = wrapper.findAll('[data-testid="erp-kpi"]')
    expect(cards).toHaveLength(2)
    expect(cards[0]!.text()).toContain('Dostępny urlop')
    expect(cards[0]!.get('[data-testid="erp-kpi-value"]').text()).toBe('14 dni')
    expect(cards[0]!.text()).toContain('z 26 dni')
    expect(cards[1]!.get('[data-testid="erp-icon-tile"]').attributes('data-tone')).toBe('amber')
    expect(cards[1]!.findAll('span').at(-1)!.text()).toBe('2')
  })
})

describe('ErpList / ErpListItem', () => {
  it('wiersz: kafelek, tytuł, meta i badge statusu; slot aside zastępuje badge', () => {
    const wrapper = mount(ErpList, {
      props: { label: 'Wnioski' },
      slots: {
        default: () => [
          h(ErpListItem, {
            title: 'Wniosek urlopowy',
            meta: 'WNI-2026-00412 · 10 lis 2026',
            tone: 'violet',
            status: 'Do akceptacji',
            statusTone: 'amber',
          }),
          h(ErpListItem, { title: 'PIT-11' }, { aside: () => h('a', { href: '#' }, 'PDF') }),
        ],
      },
    })
    const items = wrapper.findAll('[data-testid="erp-list-item"]')
    expect(items).toHaveLength(2)
    expect(items[0]!.element.tagName).toBe('LI')
    expect(items[0]!.text()).toContain('WNI-2026-00412 · 10 lis 2026')
    expect(items[0]!.get('[data-testid="erp-icon-tile"]').attributes('data-tone')).toBe('violet')
    expect(items[0]!.get('[data-testid="erp-status-badge"]').text()).toBe('Do akceptacji')
    expect(items[0]!.get('[data-testid="erp-status-badge"]').attributes('data-tone')).toBe('amber')
    expect(items[1]!.find('[data-testid="erp-status-badge"]').exists()).toBe(false)
    expect(items[1]!.get('a').text()).toBe('PDF')
  })
})

describe('ErpSectionCard', () => {
  it('tytuł h2 opisuje sekcję, akcja z trasą to link „… →”', async () => {
    const router = await createTestRouter('/erp-portal/dashboard')
    const wrapper = mount(ErpSectionCard, {
      props: {
        title: 'Ostatnie wnioski',
        actionLabel: 'Zobacz wszystkie',
        actionTo: { name: 'erp-requests' },
      },
      slots: { default: '<p>treść</p>' },
      global: { plugins: [router] },
    })
    const heading = wrapper.get('h2')
    expect(heading.text()).toBe('Ostatnie wnioski')
    expect(wrapper.get('section').attributes('aria-labelledby')).toBe(heading.attributes('id'))
    const action = wrapper.get('[data-testid="erp-section-action"]')
    expect(action.element.tagName).toBe('A')
    expect(action.attributes('href')).toBe('/erp-portal/requests')
    expect(action.text()).toBe('Zobacz wszystkie →')
    expect(wrapper.text()).toContain('treść')
  })

  it('akcja bez trasy to przycisk emitujący action; bez etykiety – brak akcji', async () => {
    const wrapper = mount(ErpSectionCard, { props: { title: 'Paski', actionLabel: 'Wszystkie' } })
    const action = wrapper.get('[data-testid="erp-section-action"]')
    expect(action.element.tagName).toBe('BUTTON')
    await action.trigger('click')
    expect(wrapper.emitted('action')).toHaveLength(1)

    const plain = mount(ErpSectionCard, { props: { title: 'Aktualności' } })
    expect(plain.find('[data-testid="erp-section-action"]').exists()).toBe(false)
  })
})

describe('ErpPageHeader', () => {
  it('opcjonalny okruszek nad tytułem (link z nazwą bez „‹”)', async () => {
    const router = await createTestRouter('/erp-portal/requests/new')
    const wrapper = mount(ErpPageHeader, {
      props: { title: 'Nowy wniosek', backLabel: 'Wnioski', backTo: { name: 'erp-requests' } },
      global: { plugins: [router] },
    })
    const back = wrapper.get('nav[aria-label="Okruszki"] a')
    expect(back.text()).toBe('‹ Wnioski')
    expect(back.get('[aria-hidden="true"]').text()).toBe('‹')
    expect(back.attributes('href')).toBe('/erp-portal/requests')
    expect(
      mount(ErpPageHeader, { props: { title: 'X' } })
        .find('nav')
        .exists(),
    ).toBe(false)
  })

  it('h1, podtytuł i przycisk emitujący action', async () => {
    const wrapper = mount(ErpPageHeader, {
      props: { title: 'Wnioski', subtitle: 'Opis', actionLabel: 'Nowy wniosek' },
    })
    expect(wrapper.get('h1').text()).toBe('Wnioski')
    expect(wrapper.text()).toContain('Opis')
    const action = wrapper.get('[data-testid="erp-page-action"]')
    expect(action.text()).toBe('Nowy wniosek')
    expect(action.find('svg').exists()).toBe(true)
    await action.trigger('click')
    expect(wrapper.emitted('action')).toHaveLength(1)
  })

  it('z actionTo przycisk jest linkiem; bez actionLabel – brak przycisku', async () => {
    const router = await createTestRouter('/erp-portal/dashboard')
    const wrapper = mount(ErpPageHeader, {
      props: { title: 'Pulpit', actionLabel: 'Nowy wniosek', actionTo: { name: 'erp-requests' } },
      global: { plugins: [router] },
    })
    expect(wrapper.get('[data-testid="erp-page-action"]').attributes('href')).toBe(
      '/erp-portal/requests',
    )
    expect(
      mount(ErpPageHeader, { props: { title: 'X' } })
        .find('button')
        .exists(),
    ).toBe(false)
  })
})

describe('ErpWeekChart', () => {
  const mountChart = () => mount(ErpWeekChart, { props: { days: week } })

  it('wartości godzin, „Święto” i „—” dla dni bez danych', () => {
    const values = mountChart()
      .findAll('[data-testid="erp-week-value"]')
      .map((el) => el.text())
    expect(values).toEqual(['8 h', '7,5 h', 'Święto', '6 h', '—'])
  })

  it('czytnik ekranu dostaje datę po polsku; 0 min ≠ brak danych', () => {
    const wrapper = mount(ErpWeekChart, {
      props: {
        days: [
          { date: '2026-11-12', label: 'Cz', minutes: 0, isToday: true },
          { date: '2026-11-13', label: 'Pt', minutes: null, isToday: false },
        ],
      },
    })
    const labels = wrapper.findAll('.sr-only').map((el) => el.text())
    expect(labels).toEqual([
      'czwartek, 12 listopada: 0 h (dziś)',
      'piątek, 13 listopada: brak danych',
    ])
    expect(wrapper.text()).not.toContain('2026-11-12')
    const values = wrapper.findAll('[data-testid="erp-week-value"]').map((el) => el.text())
    expect(values).toEqual(['0 h', '—'])
  })

  it('wysokość słupka 8 px/h, dni bez pracy – tor 4 px', () => {
    const bars = mountChart().findAll('[data-testid="erp-week-bar"]')
    expect(bars.map((bar) => bar.attributes('style'))).toEqual([
      'height: 64px;',
      'height: 60px;',
      'height: 4px;',
      'height: 48px;',
      'height: 4px;',
    ])
    expect(bars[2]!.classes()).toContain('bg-eod-chart-track')
  })

  it('dzień bieżący: aria-current, jaśniejszy słupek i pogrubiona etykieta', () => {
    const days = mountChart().findAll('[data-testid="erp-week-day"]')
    const today = days.filter((day) => day.attributes('aria-current') === 'date')
    expect(today).toHaveLength(1)
    expect(today[0]!.get('[data-testid="erp-week-bar"]').classes()).toContain(
      'bg-eod-primary-muted',
    )
    expect(today[0]!.text()).toContain('(dziś)')
    expect(today[0]!.findAll('span').at(-1)!.classes()).toContain('font-semibold')
    expect(days[0]!.get('[data-testid="erp-week-bar"]').classes()).toContain('bg-eod-primary')
  })

  it('ErpWorkWeekCard sumuje tydzień i pokazuje wymiar', async () => {
    const router = await createTestRouter('/erp-portal/dashboard')
    const wrapper = mount(ErpWorkWeekCard, {
      props: { days: week, normMinutes: 1920, detailsTo: { name: 'erp-work-time' } },
      global: { plugins: [router] },
    })
    expect(wrapper.get('h2').text()).toBe('Czas pracy – ten tydzień')
    expect(wrapper.get('[data-testid="erp-work-week-total"]').text()).toBe('21 h 30 min')
    expect(wrapper.text()).toContain('z 32 h')
    expect(wrapper.get('[data-testid="erp-section-action"]').attributes('href')).toBe(
      '/erp-portal/work-time',
    )
  })
})

describe('ErpFieldGrid / ErpStatList / ErpPageSkeleton', () => {
  const items = [
    { id: 'a', label: 'Wymiar miesiąca', value: '160 h' },
    { id: 'b', label: 'Nadgodziny', value: '1 h' },
  ]

  it('ErpFieldGrid – lista opisów etykieta/wartość', () => {
    const wrapper = mount(ErpFieldGrid, { props: { fields: items } })
    expect(
      wrapper
        .get('dl')
        .findAll('dt')
        .map((dt) => dt.text()),
    ).toEqual(['Wymiar miesiąca', 'Nadgodziny'])
    expect(wrapper.findAll('[data-testid="erp-field"]')).toHaveLength(2)
  })

  it('ErpStatList – warianty summary/breakdown i wyszarzenie', () => {
    const summary = mount(ErpStatList, { props: { items } })
    expect(summary.get('dl').classes()).toContain('text-xs')
    expect(summary.get('dd').classes()).toContain('font-semibold')

    const muted = mount(ErpStatList, { props: { items, variant: 'breakdown', muted: true } })
    expect(muted.get('dl > div').classes()).toContain('text-eod-muted-foreground')
    expect(muted.get('dd').classes()).toContain('font-medium')
    expect(muted.get('dd').text()).toBe('160 h')
  })

  it('ErpPageSkeleton – aria-busy, KPI opcjonalne', () => {
    const withKpis = mount(ErpPageSkeleton, { props: { label: 'Wczytywanie' } })
    expect(withKpis.get('section').attributes('aria-busy')).toBe('true')
    expect(withKpis.get('section').attributes('aria-label')).toBe('Wczytywanie')
    expect(withKpis.findAll('[data-slot="skeleton"]')).toHaveLength(8)
    const single = mount(ErpPageSkeleton, {
      props: { label: 'Lista', kpis: false, layout: 'single' },
    })
    expect(single.findAll('[data-slot="skeleton"]')).toHaveLength(1)
  })
})
