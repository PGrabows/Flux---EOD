import type { ErpFormOption, ErpProcessStep } from '../types'
import { toErpFormOptions } from '../utils/options'
import { toErpProcessSteps } from '../utils/steps'
import { ERP_FORM_OPTIONAL_LABEL } from '../utils/text'
import {
  normalizeBankAccount,
  PERSONAL_DATA_ADDRESS_FIELDS,
  PERSONAL_DATA_DOMESTIC_COUNTRY,
  type PersonalDataAddress,
  type PersonalDataAddressTarget,
  type PersonalDataChangeKind,
  type PersonalDataFormContext,
  type PersonalDataFormOutput,
} from './schemas'

export const PERSONAL_DATA_SUBMIT_LABEL = 'Złóż wniosek'

export const PERSONAL_DATA_CORRESPONDENCE_OPTIONS: ErpFormOption[] = [
  { value: 'same', label: 'Taki sam jak zamieszkania' },
  { value: 'other', label: 'Inny adres' },
]

/** „ul. Leśna 12/4, 30-001 Kraków”. */
export function formatPersonalDataAddress(address: PersonalDataAddress): string {
  return `${address.street}, ${address.postalCode} ${address.city}`
}

export function toChangeKindOptions(
  context: Pick<PersonalDataFormContext, 'changeKinds'>,
): ErpFormOption[] {
  return toErpFormOptions(context.changeKinds)
}

export function toCountryOptions(
  context: Pick<PersonalDataFormContext, 'countries'>,
): ErpFormOption[] {
  return toErpFormOptions(context.countries)
}

/** Pole „Obecne dane · auto” dla wybranego rodzaju zmiany (brak rodzaju – `null`). */
export function getPersonalDataCurrentValue(
  kind: string,
  current: PersonalDataFormContext['current'],
): string | null {
  switch (kind as PersonalDataChangeKind) {
    case 'residential-address':
      return formatPersonalDataAddress(current.residentialAddress)
    case 'correspondence-address':
      return current.correspondenceAddress
        ? formatPersonalDataAddress(current.correspondenceAddress)
        : 'Taki sam jak adres zamieszkania'
    case 'last-name':
      return current.lastName
    case 'bank-account':
      return current.bankAccount
    case 'phone':
      return current.phone
    case 'email':
      return current.email
    default:
      return null
  }
}

export interface PersonalDataDocumentInfo {
  required: boolean
  /** Dopisek nagłówka sekcji – „opcjonalnie” (Figma) albo „wymagane”. */
  aside: string
  hint: string | null
}

/** Sekcja „Dokument potwierdzający” zależna od rodzaju zmiany. */
export function getPersonalDataDocumentInfo(
  kind: string,
  context: Pick<PersonalDataFormContext, 'changeKinds'>,
): PersonalDataDocumentInfo {
  const definition = context.changeKinds.find((item) => item.id === kind)
  const required = definition?.documentRequired ?? false
  return {
    required,
    aside: required ? 'wymagane' : ERP_FORM_OPTIONAL_LABEL,
    hint: definition?.documentHint ?? null,
  }
}

/** „Przebieg akceptacji”: Ty (złożenie) → dział kadr (z danych serwera). */
export function toPersonalDataApprovalSteps(
  context: Pick<PersonalDataFormContext, 'approvalSteps'>,
): ErpProcessStep[] {
  return toErpProcessSteps(
    { action: 'złożenie wniosku', submitLabel: PERSONAL_DATA_SUBMIT_LABEL },
    context.approvalSteps,
  )
}

/**
 * Kod pocztowy w trakcie wpisywania: w Polsce same cyfry z łącznikiem po dwóch („31234” →
 * „31-234”); za granicą – bez zmian.
 */
export function formatPostalCodeInput(raw: string, country: string): string {
  if (country !== PERSONAL_DATA_DOMESTIC_COUNTRY) return raw
  const digits = raw.replace(/\D/g, '').slice(0, 5)
  return digits.length > 2 ? `${digits.slice(0, 2)}-${digits.slice(2)}` : digits
}

export interface PersonalDataAddressPayload {
  street: string
  postalCode: string
  city: string
  country: string
}

export type PersonalDataNewData =
  | {
      kind: 'residential-address'
      address: PersonalDataAddressPayload
      /** `null` – adres do korespondencji taki sam jak zamieszkania. */
      correspondenceAddress: PersonalDataAddressPayload | null
    }
  | { kind: 'correspondence-address'; address: PersonalDataAddressPayload }
  | { kind: 'last-name'; lastName: string }
  | { kind: 'bank-account'; bankAccount: string }
  | { kind: 'phone'; phone: string }
  | { kind: 'email'; email: string }

function addressOf(
  values: PersonalDataFormOutput,
  target: PersonalDataAddressTarget,
): PersonalDataAddressPayload {
  const fields = PERSONAL_DATA_ADDRESS_FIELDS[target]
  return {
    street: values[fields.street],
    postalCode: values[fields.postalCode],
    city: values[fields.city],
    country: values[fields.country],
  }
}

/**
 * Wartości po walidacji → dane wysyłki: tylko pola wybranego rodzaju (ukryte pola innych
 * rodzajów nie trafiają do serwera), numer rachunku znormalizowany (`PL` + 26 cyfr).
 */
export function toPersonalDataSubmission(values: PersonalDataFormOutput): {
  changeKind: PersonalDataChangeKind
  effectiveDate: string
  newData: PersonalDataNewData
} {
  const kind = values.changeKind as PersonalDataChangeKind
  const newData = ((): PersonalDataNewData => {
    switch (kind) {
      case 'residential-address':
        return {
          kind,
          address: addressOf(values, 'residential'),
          correspondenceAddress:
            values.correspondenceMode === 'other' ? addressOf(values, 'correspondence') : null,
        }
      case 'correspondence-address':
        return { kind, address: addressOf(values, 'correspondence') }
      case 'last-name':
        return { kind, lastName: values.lastName }
      case 'bank-account':
        return { kind, bankAccount: normalizeBankAccount(values.bankAccount) }
      case 'phone':
        return { kind, phone: values.phone }
      case 'email':
        return { kind, email: values.email }
    }
  })()
  return { changeKind: kind, effectiveDate: values.effectiveDate, newData }
}
