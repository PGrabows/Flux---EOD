import type { Component } from 'vue'

import type { ErpRequestFormType } from '../request-form-types'

/**
 * Props przekazywane komponentowi formularza przez `ErpRequestFormView`. `variant` – wariant
 * z `?variant=` po walidacji (`parseRequestFormVariant`), `null` – brak/nieznany.
 */
export interface ErpRequestFormComponentProps {
  type: ErpRequestFormType
  variant: string | null
}

/** Definicja formularza wniosku: nazwa (h1 widoku) i leniwie ładowany komponent formularza. */
export interface ErpRequestFormDefinition {
  label: string
  /** Brak – formularz jeszcze niedostępny (widok pokazuje komunikat „wkrótce”). */
  component?: () => Promise<{ default: Component }>
}

/**
 * Rejestr formularzy wniosków – `Record` wymusza wpis dla każdego rodzaju. Formularz to
 * katalog `request-forms/<rodzaj>/` z komponentem ładowanym leniwie (osobny chunk), np.
 * `component: () => import('./leave/LeaveRequestForm.vue')`. Komponent renderuje całą stronę
 * przez `ErpRequestFormLayout` (nagłówek z akcjami, sekcje, panel boczny); rodzaje bez
 * komponentu – komunikat „wkrótce” w `ErpRequestFormView`.
 * TODO(ERP): pozostałe formularze wniosków (urlop na żądanie/okolicznościowy, kadrowe, korekta).
 */
export const ERP_REQUEST_FORMS: Record<ErpRequestFormType, ErpRequestFormDefinition> = {
  leave: {
    label: 'Wniosek urlopowy',
    component: () => import('./leave/LeaveRequestForm.vue'),
  },
  'on-demand-leave': { label: 'Urlop na żądanie' },
  'special-leave': { label: 'Urlop okolicznościowy' },
  'personal-data': {
    label: 'Zmiana danych osobowych',
    component: () => import('./personal-data/PersonalDataRequestForm.vue'),
  },
  'emergency-contact': { label: 'Powiadomienie osoby bliskiej' },
  'family-member': { label: 'Rejestracja członka rodziny' },
  certificate: { label: 'Zaświadczenie' },
  'bhp-alert': {
    label: 'Alert BHP',
    component: () => import('./bhp-alert/BhpAlertRequestForm.vue'),
  },
  ideabox: { label: 'IdeaBox', component: () => import('./ideabox/IdeaBoxRequestForm.vue') },
  'work-time-correction': { label: 'Korekta czasu pracy' },
}

export function getErpRequestForm(type: ErpRequestFormType): ErpRequestFormDefinition {
  return ERP_REQUEST_FORMS[type]
}
