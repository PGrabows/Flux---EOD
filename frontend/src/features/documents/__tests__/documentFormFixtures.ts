import type { DocumentFormContext, DocumentFormValues } from '../documentFormSchema'
import type { BudgetOption } from '../types'
import { toContractorEntry } from '../utils/contractors'

/** Budżety jak w Figmie: w budżecie (60 750 PLN) i przekroczenie (12 500 PLN). */
export const FORM_BUDGETS: readonly BudgetOption[] = [
  { code: 'FIN-2026-01', name: 'Oprogramowanie i licencje', limit: 120000, remaining: 60750 },
  { code: 'FIN-2026-02', name: 'Usługi zewnętrzne i doradztwo', limit: 80000, remaining: 12500 },
]

export const NEXORA = toContractorEntry({
  id: 'Nexora Sp. z o.o.',
  name: 'Nexora Sp. z o.o.',
  nip: '5213456784',
})
export const FLUXIS = toContractorEntry({
  id: 'Fluxis Sp. z o.o.',
  name: 'Fluxis Sp. z o.o.',
  nip: '5831002033',
})

export const FORM_CONTEXT: DocumentFormContext = {
  recipients: ['Michał Zawadzki'],
  contractors: [NEXORA.label, FLUXIS.label],
  budgets: FORM_BUDGETS,
  titleRequired: false,
}

/** Poprawne wartości formularza (dane z makiety Figmy). */
export function validFormValues(): DocumentFormValues {
  return {
    type: 'invoice',
    subtype: 'cost',
    title: '',
    externalNumber: 'FV/10/2026/0457',
    documentDate: '2026-10-28',
    archiveNumber: 'ARCH/2026/FK/00457',
    recipient: 'Michał Zawadzki',
    description: 'Faktura za licencje oprogramowania oraz wsparcie techniczne na IV kwartał 2026.',
    netAmount: '18 450,00',
    vatRate: '23',
    currency: 'PLN',
    poCode: 'PO-2026-0312',
    poAmount: '24 000,00',
    paymentDueDate: '2026-11-10',
    budgetCode: 'FIN-2026-01',
    overrunJustification: '',
    seller: NEXORA.label,
    buyer: FLUXIS.label,
  }
}
