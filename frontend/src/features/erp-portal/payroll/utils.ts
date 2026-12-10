import { parseISO } from 'date-fns'

import { pluralizePl } from '@/lib/format'

import type { ErpKpiItem } from '../types'
import {
  capitalizePl,
  formatErpAmount,
  formatErpCurrency,
  formatErpDate,
  formatErpMonth,
  formatErpShortDate,
  joinErpMeta,
} from '../utils/format'
import type {
  PayrollBreakdown,
  PayrollBreakdownLine,
  PayrollData,
  PayrollViewModel,
  Payslip,
  PayslipRow,
  TaxDocument,
  TaxDocumentEntry,
} from './types'

const PAYOUT_FORMS = ['wypłata', 'wypłaty', 'wypłat'] as const

/** Paski od najnowszego okresu (`yyyy-MM` sortuje się leksykograficznie). */
export function sortPayslips(payslips: readonly Payslip[]): Payslip[] {
  return [...payslips].sort((a, b) => b.period.localeCompare(a.period))
}

/**
 * Paski już wypłacone (`paidOn <= asOf`), od najnowszego okresu. Pasek przyszłej wypłaty
 * (serwer może go udostępnić wcześniej) nie jest „ostatnią wypłatą”.
 */
export function getPaidPayslips(data: Pick<PayrollData, 'payslips' | 'asOf'>): Payslip[] {
  const asOfDay = data.asOf.slice(0, 10)
  return sortPayslips(data.payslips.filter((slip) => slip.paidOn <= asOfDay))
}

/** Ostatnia wypłata – najnowszy pasek z `paidOn <= asOf` (jak KPI na Pulpicie). */
export function getLastPayslip(data: Pick<PayrollData, 'payslips' | 'asOf'>): Payslip | undefined {
  return getPaidPayslips(data)[0]
}

/**
 * „Wypłacono w {rok}” – wypłaty, które trafiły na konto w roku `asOf` (wg `paidOn`, nie
 * okresu: pasek za grudzień wypłacony w styczniu liczy się do nowego roku).
 */
export function getYearPayouts(data: Pick<PayrollData, 'payslips' | 'asOf'>): {
  year: number
  count: number
  netMinor: number
} {
  const year = parseISO(data.asOf).getFullYear()
  const slips = getPaidPayslips(data).filter((slip) => slip.paidOn.startsWith(`${year}-`))
  return {
    year,
    count: slips.length,
    netMinor: slips.reduce((sum, slip) => sum + slip.netMinor, 0),
  }
}

export function getPayrollKpis(data: PayrollData): ErpKpiItem[] {
  const { currency, nextPayout } = data
  const latest = getLastPayslip(data)
  const yearPayouts = getYearPayouts(data)

  return [
    {
      id: 'last-net',
      label: 'Ostatnia wypłata (netto)',
      value: latest ? formatErpCurrency(latest.netMinor, currency) : '—',
      description: latest
        ? `za ${formatErpMonth(latest.period)} · wypłacono ${formatErpShortDate(latest.paidOn)}`
        : 'brak wypłat',
      tone: 'green',
    },
    {
      id: 'gross',
      label: 'Wynagrodzenie brutto',
      value: latest ? formatErpCurrency(latest.grossMinor, currency) : '—',
      description: latest ? `za ${formatErpMonth(latest.period, true)}` : 'brak wypłat',
      tone: 'blue',
    },
    {
      id: 'next-payout',
      label: 'Następna wypłata',
      value: nextPayout ? formatErpDate(nextPayout.date) : '—',
      description: nextPayout
        ? `za ${formatErpMonth(nextPayout.period, true)}`
        : 'termin nieustalony',
      tone: 'violet',
    },
    {
      id: 'year-net',
      label: `Wypłacono w ${yearPayouts.year} (netto)`,
      value: formatErpCurrency(yearPayouts.netMinor, currency),
      // „od stycznia” – suma od początku roku (Figma), niezależnie od miesiąca 1. wypłaty.
      description:
        yearPayouts.count > 0
          ? joinErpMeta(
              'od stycznia',
              `${yearPayouts.count} ${pluralizePl(yearPayouts.count, PAYOUT_FORMS)}`,
            )
          : 'brak wypłat w tym roku',
      tone: 'amber',
    },
  ]
}

export function toPayslipRow(slip: Payslip): PayslipRow {
  return {
    id: slip.id,
    period: slip.period,
    periodLabel: capitalizePl(formatErpMonth(slip.period, true)),
    paidOnLabel: formatErpDate(slip.paidOn),
    grossLabel: formatErpAmount(slip.grossMinor),
    netLabel: formatErpAmount(slip.netMinor),
    note: slip.note,
  }
}

/** Skład wynagrodzenia: przychody, brutto, potrącenia (z minusem), netto do wypłaty. */
export function toPayrollBreakdown(slip: Payslip, currency = 'PLN'): PayrollBreakdown {
  const lines = (kind: 'earning' | 'deduction'): PayrollBreakdownLine[] =>
    slip.components
      .filter((component) => component.kind === kind)
      .map((component) => ({
        id: component.id,
        label: component.label,
        value: formatErpAmount(
          kind === 'deduction' ? -component.amountMinor : component.amountMinor,
        ),
      }))

  return {
    period: slip.period,
    periodLabel: formatErpMonth(slip.period, true),
    earnings: lines('earning'),
    grossLabel: formatErpCurrency(slip.grossMinor, currency),
    deductions: lines('deduction'),
    netLabel: formatErpCurrency(slip.netMinor, currency),
  }
}

export function toTaxDocumentEntry(document: TaxDocument): TaxDocumentEntry {
  return {
    id: document.id,
    title: document.title,
    meta: `udostępniono ${formatErpDate(document.publishedOn)}`,
  }
}

/** Dane wynagrodzeń → model widoku (paski i składy od najnowszego okresu). */
export function toPayrollViewModel(data: PayrollData): PayrollViewModel {
  const slips = sortPayslips(data.payslips)
  return {
    currency: data.currency,
    defaultPeriod: getLastPayslip(data)?.period ?? slips[0]?.period,
    kpis: getPayrollKpis(data),
    payslips: slips.map(toPayslipRow),
    breakdowns: slips.map((slip) => toPayrollBreakdown(slip, data.currency)),
    taxDocuments: data.taxDocuments.map(toTaxDocumentEntry),
  }
}
