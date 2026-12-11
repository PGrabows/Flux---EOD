import type { Ref } from 'vue'

/** Stan danych formularza dla `ErpRequestFormLayout` (szkielet / błąd z ponowieniem / treść). */
export type ErpFormStatus = 'pending' | 'error' | 'success'

/** Zapytanie o dane formularza → stan szkieletu (dane z cache mają pierwszeństwo przed błędem). */
export function toErpFormStatus(query: {
  data: Readonly<Ref<unknown>>
  isError: Readonly<Ref<boolean>>
}): ErpFormStatus {
  if (query.data.value !== undefined) return 'success'
  return query.isError.value ? 'error' : 'pending'
}
