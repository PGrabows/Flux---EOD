/*
 * Rodzaje formularzy wniosków i ich warianty. Plik bez żadnych zależności – importuje go
 * router (wzorzec ścieżki `erp-request-form`), więc nie może wciągać Zod ani komponentów.
 */

/**
 * Rodzaje formularzy wniosków – segment `:type` trasy `erp-request-form`
 * (`/erp-portal/requests/new/:type`). Pierwsze dziewięć to pozycje katalogu „Nowy wniosek”
 * (Figma); `work-time-correction` („Zgłoś korektę” w Czasie pracy) to formularz spoza
 * katalogu – patrz `docs/ERP_PORTAL_OPEN_QUESTIONS.md`. Tylko małe litery i łączniki (wzorzec
 * ścieżki routera).
 */
export const ERP_REQUEST_FORM_TYPES = [
  'leave',
  'on-demand-leave',
  'special-leave',
  'personal-data',
  'emergency-contact',
  'family-member',
  'certificate',
  'bhp-alert',
  'ideabox',
  'work-time-correction',
] as const

export type ErpRequestFormType = (typeof ERP_REQUEST_FORM_TYPES)[number]

/** Warianty zaświadczenia: o zatrudnieniu, o zarobkach, o wymiarze urlopu. */
export const ERP_CERTIFICATE_VARIANTS = ['employment', 'salary', 'leave'] as const

export type ErpCertificateVariant = (typeof ERP_CERTIFICATE_VARIANTS)[number]

/** Warianty formularzy (`?variant=`) – tylko dla rodzajów, które je mają. */
export interface ErpRequestFormVariants {
  certificate: ErpCertificateVariant
}

export type ErpRequestFormTypeWithVariant = keyof ErpRequestFormVariants

/** Wariant danego rodzaju formularza (`never` – rodzaj bez wariantów). */
export type ErpRequestFormVariantOf<T extends ErpRequestFormType> =
  T extends ErpRequestFormTypeWithVariant ? ErpRequestFormVariants[T] : never

const ERP_REQUEST_FORM_VARIANTS: {
  [K in ErpRequestFormTypeWithVariant]: readonly ErpRequestFormVariants[K][]
} = {
  certificate: ERP_CERTIFICATE_VARIANTS,
}

export function isErpRequestFormType(value: unknown): value is ErpRequestFormType {
  return (ERP_REQUEST_FORM_TYPES as readonly unknown[]).includes(value)
}

/**
 * Wartość `?variant=` → wariant formularza danego rodzaju; brak, nieznana wartość albo rodzaj
 * bez wariantów → `null` (formularz bez wstępnego wyboru).
 */
export function parseRequestFormVariant<T extends ErpRequestFormType>(
  type: T,
  raw: unknown,
): ErpRequestFormVariantOf<T> | null {
  if (!(type in ERP_REQUEST_FORM_VARIANTS)) return null
  const variants = ERP_REQUEST_FORM_VARIANTS[
    type as ErpRequestFormTypeWithVariant
  ] as readonly unknown[]
  return variants.includes(raw) ? (raw as ErpRequestFormVariantOf<T>) : null
}
