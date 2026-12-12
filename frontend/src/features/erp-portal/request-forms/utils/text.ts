/**
 * Licznik znaków pola: „42/100”. Liczy po przycięciu spacji – tak jak walidacja (`trim()`
 * przed `min`/`max`). Jednostka: kod UTF-16 (jak `maxlength` i `String.length`).
 */
export function formatErpCharCount(value: string, max: number): string {
  return `${value.trim().length}/${max}`
}

/** Etykieta pola/sekcji nieobowiązkowej (pole: „· opcjonalnie”, sekcja: „opcjonalnie”). */
export const ERP_FORM_OPTIONAL_LABEL = 'opcjonalnie'
