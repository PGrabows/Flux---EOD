/** Opcja listy wyboru formularza (`ErpFormSelect`, `ErpFormChips`). */
export interface ErpFormOption {
  value: string
  label: string
}

/**
 * Krok procesu w panelu bocznym („Przebieg akceptacji”, „Jak oceniamy pomysły”, „Po
 * zgłoszeniu”), np. `{ title: 'Anna Kowalska — przełożony', description: 'akceptacja, ok. 1 dzień' }`.
 */
export interface ErpProcessStep {
  title: string
  description?: string
}
