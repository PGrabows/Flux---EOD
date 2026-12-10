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
  component?: () => Promise<Component>
}

/**
 * Rejestr formularzy wniosków – `Record` wymusza wpis dla każdego rodzaju. Nowy formularz:
 * `component: () => import('./components/LeaveRequestForm.vue')` (osobny chunk).
 * TODO(ERP): formularze wniosków – dostarczy osobne zadanie.
 */
export const ERP_REQUEST_FORMS: Record<ErpRequestFormType, ErpRequestFormDefinition> = {
  leave: { label: 'Wniosek urlopowy' },
  'on-demand-leave': { label: 'Urlop na żądanie' },
  'special-leave': { label: 'Urlop okolicznościowy' },
  'personal-data': { label: 'Zmiana danych osobowych' },
  'emergency-contact': { label: 'Powiadomienie osoby bliskiej' },
  'family-member': { label: 'Rejestracja członka rodziny' },
  certificate: { label: 'Zaświadczenie' },
  'bhp-alert': { label: 'Alert BHP' },
  ideabox: { label: 'IdeaBox' },
  'work-time-correction': { label: 'Korekta czasu pracy' },
}

export function getErpRequestForm(type: ErpRequestFormType): ErpRequestFormDefinition {
  return ERP_REQUEST_FORMS[type]
}
