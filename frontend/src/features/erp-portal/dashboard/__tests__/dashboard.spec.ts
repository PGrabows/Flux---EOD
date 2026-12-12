import { describe, expect, it } from 'vitest'

import { NBSP } from '@/lib/format'

import { fetchErpDashboard } from '../api'
import { dashboardDataSchema } from '../schemas'
import type { DashboardData, DashboardRequest } from '../types'
import { selectRecentRequests, toDashboardViewModel } from '../utils'

describe('Pulpit ERP – dane demo', () => {
  it('model widoku odpowiada Figmie', async () => {
    const view = toDashboardViewModel(await fetchErpDashboard())

    expect(view.dateLabel).toBe('Czwartek, 12 listopada 2026')
    expect(
      view.kpis.map(({ label, value, description, tone }) => [label, value, description, tone]),
    ).toEqual([
      ['Dostępny urlop', '14 dni', 'z 26 dni w 2026 roku', 'blue'],
      ['Czas pracy w listopadzie', '62 h 30 min', 'z 64 h wymiaru czasu pracy', 'violet'],
      [
        'Ostatnia wypłata (netto)',
        `6${NBSP}120,00${NBSP}PLN`,
        'za październik · wypłacono 10 lis',
        'green',
      ],
      ['Wnioski w toku', '2', '1 do akceptacji · 1 wersja robocza', 'amber'],
    ])

    expect(
      view.recentRequests.map(({ title, meta, tone, status, statusTone }) => [
        title,
        meta,
        tone,
        status,
        statusTone,
      ]),
    ).toEqual([
      ['Wniosek urlopowy', 'WNI-2026-00412 · 10 lis 2026', 'blue', 'Do akceptacji', 'amber'],
      [
        'Zmiana danych osobowych',
        'KAD-2026-00231 · 6 lis 2026',
        'violet',
        'Zaakceptowany',
        'green',
      ],
      [
        'Alert BHP – śliska podłoga',
        'BHP-2026-00057 · 3 lis 2026',
        'amber',
        'W realizacji',
        'amber',
      ],
    ])

    // Figma Pulpitu: kafelek urlopu niebieski także dla „Do akceptacji” (zakładka
    // „Nieobecności” – bursztynowy); plakietka statusu – z enuma.
    expect(
      view.upcomingAbsences.map(({ title, meta, tone, status, statusTone }) => [
        title,
        meta,
        tone,
        status,
        statusTone,
      ]),
    ).toEqual([
      ['Urlop wypoczynkowy', '3–9 gru 2026 · 5 dni roboczych', 'blue', 'Do akceptacji', 'amber'],
      [
        'Dzień wolny – Wigilia',
        '24 gru 2026 · dzień ustawowo wolny',
        'neutral',
        'Ustawowy',
        'neutral',
      ],
    ])

    expect(view.news.map(({ meta, tone }) => [meta, tone])).toEqual([
      ['2 godz. temu', 'amber'],
      ['wczoraj · HR', 'blue'],
    ])

    expect(view.week.normMinutes).toBe(1920)
    expect(view.week.days.find((day) => day.isToday)?.label).toBe('Cz')
  })

  it('bez wypłat i wniosków w toku KPI mają opisy zastępcze', async () => {
    const data: DashboardData = {
      ...(await fetchErpDashboard()),
      lastPayout: null,
      requestsInProgress: { awaitingApproval: 0, drafts: 0 },
    }
    const kpis = toDashboardViewModel(data).kpis
    expect(kpis[2]).toMatchObject({ value: '—', description: 'brak wypłat' })
    expect(kpis[3]).toMatchObject({ value: '0', description: 'brak wniosków w toku' })
  })

  it('schemat odrzuca zduplikowane dni tygodnia i błędny numer wniosku', async () => {
    const data = await fetchErpDashboard()
    const day = data.workWeek.days[0]!
    expect(
      dashboardDataSchema.safeParse({
        ...data,
        workWeek: { ...data.workWeek, days: [day, day] },
      }).success,
    ).toBe(false)
    expect(
      dashboardDataSchema.safeParse({
        ...data,
        recentRequests: [{ ...data.recentRequests[0]!, number: 'zly-numer' }],
      }).success,
    ).toBe(false)
  })

  it('„Ostatnie wnioski”: 3 najnowsze bez wersji roboczych', () => {
    const request = (id: string, updatedOn: string, status: DashboardRequest['status']) => ({
      id,
      number: 'WNI-2026-00001',
      title: id,
      category: 'leave' as const,
      status,
      updatedOn,
    })
    const picked = selectRecentRequests([
      request('a', '2026-11-01', 'approved'),
      request('draft', '2026-11-10', 'draft'),
      request('b', '2026-11-05', 'rejected'),
      request('c', '2026-11-03', 'in-progress'),
      request('d', '2026-11-04', 'awaiting-approval'),
    ])
    expect(picked.map((item) => item.id)).toEqual(['b', 'd', 'c'])
    expect(selectRecentRequests([request('draft', '2026-11-10', 'draft')])).toEqual([])
  })

  it('schemat: nieobecność z końcem przed początkiem i czas ze strefą są odrzucane', async () => {
    const data = await fetchErpDashboard()
    const leave = data.upcomingAbsences[0]!
    expect(
      dashboardDataSchema.safeParse({
        ...data,
        upcomingAbsences: [{ ...leave, from: '2026-12-10', to: '2026-12-03' }],
      }).success,
    ).toBe(false)
    expect(dashboardDataSchema.safeParse({ ...data, asOf: '2026-11-12T14:30:00Z' }).success).toBe(
      false,
    )
  })
})
