import type { z } from 'zod'

import type { ErpKpiItem, ErpLabeledValue } from '../types'
import type {
  payrollComponentSchema,
  payrollDataSchema,
  payslipSchema,
  taxDocumentSchema,
} from './schemas'

export type PayrollData = z.infer<typeof payrollDataSchema>
export type Payslip = z.infer<typeof payslipSchema>
export type PayrollComponent = z.infer<typeof payrollComponentSchema>
export type TaxDocument = z.infer<typeof taxDocumentSchema>

/** Wiersz tabeli „Paski wypłat” (kwoty bez waluty, jak w Figmie). */
export interface PayslipRow {
  id: string
  /** Miesiąc `yyyy-MM` – klucz okresu w „Składzie wynagrodzenia”. */
  period: string
  /** „Październik 2026”. */
  periodLabel: string
  /** „10 lis 2026”. */
  paidOnLabel: string
  /** „8 450,00”. */
  grossLabel: string
  netLabel: string
  note: string | null
}

/** Pozycja składu wynagrodzenia: „Wynagrodzenie zasadnicze 7 800,00”, „Zaliczka na PIT −515,26”. */
export type PayrollBreakdownLine = ErpLabeledValue

/** Skład wynagrodzenia za jeden okres. */
export interface PayrollBreakdown {
  period: string
  /** „październik 2026”. */
  periodLabel: string
  earnings: PayrollBreakdownLine[]
  /** „8 450,00 PLN”. */
  grossLabel: string
  deductions: PayrollBreakdownLine[]
  /** „6 120,00 PLN”. */
  netLabel: string
}

/** Dokument podatkowy na liście („udostępniono 31 sty 2026”). */
export interface TaxDocumentEntry {
  id: string
  title: string
  meta: string
}

/** Dane zakładki „Wynagrodzenia” przygotowane do wyświetlenia (od najnowszego okresu). */
export interface PayrollViewModel {
  /** Waluta kwot w tabeli (podpis tabeli). */
  currency: string
  /** Okres otwierany w „Składzie wynagrodzenia” – ostatnia wypłata. */
  defaultPeriod: string | undefined
  kpis: ErpKpiItem[]
  payslips: PayslipRow[]
  breakdowns: PayrollBreakdown[]
  taxDocuments: TaxDocumentEntry[]
}
