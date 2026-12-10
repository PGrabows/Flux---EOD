import { differenceInYears, parseISO } from 'date-fns'

import { pluralizePl } from '@/lib/format'

import { ERP_CONTACT_STATUS_TONES } from '../constants'
import type { ErpListEntry } from '../types'
import { formatErpDate, formatErpDays, joinErpMeta } from '../utils/format'
import type {
  ProfileAddress,
  ProfileContractType,
  ProfileData,
  ProfileEmergencyContact,
  ProfileFamilyMember,
  ProfileField,
  ProfileRelationship,
  ProfileViewModel,
} from './types'

export const PROFILE_RELATIONSHIP_LABELS: Record<ProfileRelationship, string> = {
  spouse: 'małżonek',
  partner: 'partner',
  child: 'dziecko',
  parent: 'rodzic',
  other: 'inna osoba',
}

export const PROFILE_CONTRACT_TYPE_LABELS: Record<ProfileContractType, string> = {
  'employment-indefinite': 'Umowa o pracę, czas nieokreślony',
  'employment-fixed-term': 'Umowa o pracę, czas określony',
  'employment-probation': 'Umowa o pracę na okres próbny',
  mandate: 'Umowa zlecenie',
  b2b: 'Kontrakt B2B',
}

export const PROFILE_CONTACT_STATUS_LABELS: Record<ProfileEmergencyContact['status'], string> = {
  current: 'Aktualny',
  outdated: 'Do aktualizacji',
}

export const SAME_AS_RESIDENTIAL = 'taki sam jak zamieszkania'

/** „ul. Leśna 12/4, 30-001 Kraków”. */
export function formatProfileAddress(address: ProfileAddress): string {
  return `${address.street}, ${address.postalCode} ${address.city}`
}

/** „8 lat”, „1 rok”, „3 lata”. */
export function formatProfileAge(years: number): string {
  return `${years} ${pluralizePl(years, ['rok', 'lata', 'lat'])}`
}

export function getPersonalFields({ personal }: ProfileData): ProfileField[] {
  return [
    { id: 'full-name', label: 'Imię i nazwisko', value: personal.fullName },
    { id: 'birth-date', label: 'Data urodzenia', value: formatErpDate(personal.birthDate) },
    { id: 'pesel', label: 'PESEL', value: personal.pesel },
    {
      id: 'residential-address',
      label: 'Adres zamieszkania',
      value: formatProfileAddress(personal.residentialAddress),
    },
    { id: 'email', label: 'Adres e-mail', value: personal.email },
    { id: 'phone', label: 'Telefon', value: personal.phone },
    { id: 'bank-account', label: 'Rachunek bankowy', value: personal.bankAccount },
    {
      id: 'correspondence-address',
      label: 'Adres do korespondencji',
      value: personal.correspondenceAddress
        ? formatProfileAddress(personal.correspondenceAddress)
        : SAME_AS_RESIDENTIAL,
    },
    { id: 'marital-status', label: 'Stan cywilny', value: personal.maritalStatus },
  ]
}

export function getEmploymentFields({ employment }: ProfileData): ProfileField[] {
  return [
    { id: 'position', label: 'Stanowisko', value: employment.position },
    { id: 'department', label: 'Dział', value: employment.department },
    { id: 'supervisor', label: 'Przełożony', value: employment.supervisorName ?? '—' },
    { id: 'hired-on', label: 'Data zatrudnienia', value: formatErpDate(employment.hiredOn) },
    {
      id: 'contract-type',
      label: 'Rodzaj umowy',
      value: PROFILE_CONTRACT_TYPE_LABELS[employment.contractType],
    },
    {
      id: 'fte',
      label: 'Wymiar etatu',
      value: `${employment.fte.numerator}/${employment.fte.denominator} etatu`,
    },
    { id: 'employee-number', label: 'Numer pracownika', value: employment.employeeNumber },
    { id: 'location', label: 'Lokalizacja', value: employment.location },
    {
      id: 'annual-leave',
      label: 'Dni urlopu rocznie',
      value: formatErpDays(employment.annualLeaveDays),
    },
  ]
}

export function toEmergencyContactEntry(contact: ProfileEmergencyContact): ErpListEntry {
  return {
    id: contact.id,
    title: contact.fullName,
    meta: joinErpMeta(PROFILE_RELATIONSHIP_LABELS[contact.relationship], contact.phone),
    tone: 'red',
    status: PROFILE_CONTACT_STATUS_LABELS[contact.status],
    statusTone: ERP_CONTACT_STATUS_TONES[contact.status],
  }
}

/** „dziecko · 8 lat · w ubezpieczeniu” – wiek tylko gdy serwer podał datę urodzenia. */
export function toFamilyMemberEntry(member: ProfileFamilyMember, asOf: Date): ErpListEntry {
  const age = member.birthDate
    ? formatProfileAge(differenceInYears(asOf, parseISO(member.birthDate)))
    : null
  return {
    id: member.id,
    title: member.fullName,
    meta: joinErpMeta(
      PROFILE_RELATIONSHIP_LABELS[member.relationship],
      age,
      member.insured && 'w ubezpieczeniu',
    ),
    tone: 'violet',
  }
}

export function toProfileViewModel(data: ProfileData): ProfileViewModel {
  const asOf = parseISO(data.asOf)
  return {
    personal: getPersonalFields(data),
    employment: getEmploymentFields(data),
    emergencyContact: data.emergencyContact ? toEmergencyContactEntry(data.emergencyContact) : null,
    familyMembers: data.familyMembers.map((member) => toFamilyMemberEntry(member, asOf)),
  }
}
