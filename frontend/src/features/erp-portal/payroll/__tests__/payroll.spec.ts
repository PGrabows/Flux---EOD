import { describe, expect, it } from 'vitest'

import { fetchErpPayroll } from '../api'
import rawPayroll from '../mocks/payroll.json'
import { payrollDataSchema, payslipSchema, sumPayrollComponents } from '../schemas'
import type { PayrollData } from '../types'
import {
  getLastPayslip,
  getPayrollKpis,
  getYearPayouts,
  toPayrollBreakdown,
  toPayrollViewModel,
} from '../utils'

const NBSP = ' '
const nb = (text: string) => text.replace(/ /g, NBSP)

const data = payrollDataSchema.parse(rawPayroll)

describe('payroll – schemat i dane demo', () => {
  it('dane demo przechodzą walidację', async () => {
    await expect(fetchErpPayroll()).resolves.toMatchObject({ asOf: '2026-11-12T14:30:00' })
    expect(data.payslips).toHaveLength(10)
  })

  it('każdy pasek sumuje się: brutto = Σ przychodów, netto = brutto − Σ potrąceń', () => {
    for (const slip of data.payslips) {
      const earnings = sumPayrollComponents(slip.components, 'earning')
      const deductions = sumPayrollComponents(slip.components, 'deduction')
      expect(earnings).toBe(slip.grossMinor)
      expect(earnings - deductions).toBe(slip.netMinor)
    }
  })

  const slip = data.payslips[0]!

  it('odrzuca pasek, którego brutto lub netto nie zgadza się ze składnikami', () => {
    expect(payslipSchema.safeParse({ ...slip, grossMinor: slip.grossMinor + 1 }).success).toBe(
      false,
    )
    expect(payslipSchema.safeParse({ ...slip, netMinor: slip.netMinor - 1 }).success).toBe(false)
  })

  it('netto może być ujemne (korekta) – brutto i składniki nie', () => {
    const correction = {
      ...slip,
      grossMinor: 10000,
      netMinor: -5000,
      components: [
        { id: 'e1', label: 'Wynagrodzenie', kind: 'earning', amountMinor: 10000 },
        { id: 'd1', label: 'Potrącenie nadpłaty', kind: 'deduction', amountMinor: 15000 },
      ],
    }
    expect(payslipSchema.safeParse(correction).success).toBe(true)
    expect(payslipSchema.safeParse({ ...slip, grossMinor: -1 }).success).toBe(false)
    const view = toPayrollBreakdown(payslipSchema.parse(correction))
    expect(view.netLabel).toBe(nb('−50,00 PLN'))
  })

  it('odrzuca kwoty niecałkowite, ujemne i błędne okresy', () => {
    const withAmount = (amountMinor: number) => ({
      ...slip,
      components: [{ ...slip.components[0]!, amountMinor }],
    })
    expect(payslipSchema.safeParse(withAmount(12.5)).success).toBe(false)
    expect(payslipSchema.safeParse(withAmount(-100)).success).toBe(false)
    expect(payslipSchema.safeParse({ ...slip, period: '2026-13' }).success).toBe(false)
    expect(payslipSchema.safeParse({ ...slip, components: [] }).success).toBe(false)
  })

  it('odrzuca zduplikowane okresy', () => {
    const duplicated = { ...rawPayroll, payslips: [slip, slip] }
    expect(payrollDataSchema.safeParse(duplicated).success).toBe(false)
  })
})

describe('payroll – ostatnia wypłata i suma roku', () => {
  const base = data.payslips.find((s) => s.period === '2026-10')!
  const slipOf = (period: string, paidOn: string, netMinor = base.netMinor) => ({
    ...base,
    id: `pay-${period}`,
    period,
    paidOn,
    netMinor,
  })

  it('ostatnia wypłata = najnowszy pasek z paidOn <= asOf (przyszły pasek pomijany)', () => {
    const withFuture = { ...data, payslips: [...data.payslips, slipOf('2026-11', '2026-12-10')] }
    expect(getLastPayslip(withFuture)?.period).toBe('2026-10')
    // Wypłata tego samego dnia co `asOf` już się liczy.
    const sameDay = { ...data, asOf: '2026-12-10T08:00:00', payslips: withFuture.payslips }
    expect(getLastPayslip(sameDay)?.period).toBe('2026-11')
  })

  it('„Wypłacono w roku” liczone po roku paidOn, nie okresu', () => {
    const asOf = '2027-01-20T09:00:00'
    const payslips = [slipOf('2026-11', '2026-12-10', 100), slipOf('2026-12', '2027-01-10', 200)]
    expect(getYearPayouts({ asOf, payslips })).toEqual({ year: 2027, count: 1, netMinor: 200 })
    expect(getYearPayouts(data)).toEqual({ year: 2026, count: 10, netMinor: 6_120_000 })
  })

  it('domyślny okres składu = ostatnia wypłata', () => {
    const withFuture = { ...data, payslips: [...data.payslips, slipOf('2026-11', '2026-12-10')] }
    expect(toPayrollViewModel(withFuture).defaultPeriod).toBe('2026-10')
  })
})

describe('payroll – model widoku', () => {
  const view = toPayrollViewModel(data)

  it('KPI jak w Figmie', () => {
    expect(
      view.kpis.map(({ label, value, description, tone }) => ({ label, value, description, tone })),
    ).toEqual([
      {
        label: 'Ostatnia wypłata (netto)',
        value: nb('6 120,00 PLN'),
        description: 'za październik · wypłacono 10 lis',
        tone: 'green',
      },
      {
        label: 'Wynagrodzenie brutto',
        value: nb('8 450,00 PLN'),
        description: 'za październik 2026',
        tone: 'blue',
      },
      {
        label: 'Następna wypłata',
        value: '10 gru 2026',
        description: 'za listopad 2026',
        tone: 'violet',
      },
      {
        label: 'Wypłacono w 2026 (netto)',
        value: nb('61 200,00 PLN'),
        description: 'od stycznia · 10 wypłat',
        tone: 'amber',
      },
    ])
  })

  it('paski od najnowszego, z uwagą przy premii', () => {
    expect(
      view.payslips
        .slice(0, 5)
        .map((row) => [row.periodLabel, row.paidOnLabel, row.grossLabel, row.netLabel, row.note]),
    ).toEqual([
      ['Październik 2026', '10 lis 2026', nb('8 450,00'), nb('6 120,00'), null],
      ['Wrzesień 2026', '10 paź 2026', nb('8 450,00'), nb('6 120,00'), null],
      ['Sierpień 2026', '10 wrz 2026', nb('8 450,00'), nb('6 120,00'), null],
      ['Lipiec 2026', '10 sie 2026', nb('8 450,00'), nb('6 120,00'), null],
      ['Czerwiec 2026', '10 lip 2026', nb('9 200,00'), nb('6 640,00'), 'Premia kwartalna'],
    ])
  })

  it('skład wynagrodzenia za październik jak w Figmie', () => {
    expect(view.breakdowns[0]).toEqual({
      period: '2026-10',
      periodLabel: 'październik 2026',
      earnings: [
        { id: 'e1', label: 'Wynagrodzenie zasadnicze', value: nb('7 800,00') },
        { id: 'e2', label: 'Dodatek funkcyjny', value: '650,00' },
      ],
      grossLabel: nb('8 450,00 PLN'),
      deductions: [
        { id: 'd1', label: 'Składki ZUS (pracownik)', value: nb('−1 158,50') },
        { id: 'd2', label: 'Składka zdrowotna', value: '−656,24' },
        { id: 'd3', label: 'Zaliczka na PIT', value: '−515,26' },
      ],
      netLabel: nb('6 120,00 PLN'),
    })
  })

  it('dokumenty podatkowe z datą udostępnienia', () => {
    expect(view.taxDocuments).toEqual([
      { id: 'pit-11-2025', title: 'PIT-11 za 2025 rok', meta: 'udostępniono 31 sty 2026' },
      {
        id: 'annual-2025',
        title: 'Roczne zestawienie wynagrodzeń 2025',
        meta: 'udostępniono 15 sty 2026',
      },
    ])
  })

  it('premia trafia do składu czerwca', () => {
    const june = toPayrollBreakdown(data.payslips.find((s) => s.period === '2026-06')!)
    expect(june.earnings.map((line) => line.label)).toContain('Premia kwartalna')
    expect(june.netLabel).toBe(nb('6 640,00 PLN'))
  })

  it('bez pasków i terminu wypłaty – KPI z kreską', () => {
    const empty: PayrollData = { ...data, payslips: [], nextPayout: null }
    expect(getPayrollKpis(empty).map((kpi) => [kpi.value, kpi.description])).toEqual([
      ['—', 'brak wypłat'],
      ['—', 'brak wypłat'],
      ['—', 'termin nieustalony'],
      [nb('0,00 PLN'), 'brak wypłat w tym roku'],
    ])
  })
})
