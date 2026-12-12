import type { ErpFormDictionaryItem } from '../schemas'
import type { ErpFormOption } from '../types'

/** Słownik z serwera → opcje listy wyboru / chipów (`value = id`). */
export function toErpFormOptions(items: readonly ErpFormDictionaryItem[]): ErpFormOption[] {
  return items.map((item) => ({ value: item.id, label: item.label }))
}
