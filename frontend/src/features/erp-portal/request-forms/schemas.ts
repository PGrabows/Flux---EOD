import { z } from 'zod'

import { erpIdSchema } from '../schemas'

/**
 * Pozycja słownika formularza z serwera (rodzaj urlopu, kraj, kategoria, obszar zakładu…):
 * `{ id, label }` – na liście wyboru `value = id` (`toErpFormOptions`).
 */
export const erpFormDictionaryItemSchema = z.object({
  id: erpIdSchema,
  label: z.string().min(1).max(120),
})

/** Osoba w słowniku formularza (zastępca, świadek…) – opcjonalnie z działem. */
export const erpFormPersonSchema = erpFormDictionaryItemSchema.extend({
  department: z.string().min(1).max(120).optional(),
})

export type ErpFormDictionaryItem = z.infer<typeof erpFormDictionaryItemSchema>
export type ErpFormPerson = z.infer<typeof erpFormPersonSchema>

/**
 * Słownik: od 1 (domyślnie) do `max` pozycji o unikalnych `id`. `item` – schemat pozycji
 * (np. z dodatkowymi polami).
 */
export function erpFormDictionarySchema<
  TItem extends z.ZodType<{ id: string }> = typeof erpFormDictionaryItemSchema,
>(max: number, item: TItem = erpFormDictionaryItemSchema as unknown as TItem, min = 1) {
  return z
    .array(item)
    .min(min)
    .max(max)
    .refine((items) => new Set(items.map((entry) => entry.id)).size === items.length, {
      message: 'Powtórzony identyfikator pozycji',
    })
}

/**
 * Krok procesu po złożeniu z serwera: „Anna Kowalska — przełożony” / „akceptacja, ok. 1 dzień”;
 * bez roli – sam aktor (np. „Działania naprawcze”).
 */
export const erpProcessStepSchema = z.object({
  actor: z.string().min(1).max(120),
  role: z.string().min(1).max(60).optional(),
  description: z.string().max(120).optional(),
})

export type ErpProcessStepData = z.infer<typeof erpProcessStepSchema>

/** Zalogowany pracownik (autor / zgłaszający) – `mocks/employee.json`. */
export const erpFormEmployeeSchema = z.object({
  id: erpIdSchema,
  name: z.string().min(1).max(120),
})

export type ErpFormEmployee = z.infer<typeof erpFormEmployeeSchema>
