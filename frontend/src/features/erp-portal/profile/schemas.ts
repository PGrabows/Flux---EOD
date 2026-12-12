import { z } from 'zod'

import {
  erpContactStatusSchema,
  erpIdSchema,
  erpIsoDateSchema,
  erpIsoDateTimeSchema,
  erpPhoneSchema,
} from '../schemas'

const nameSchema = z.string().min(1).max(120)
const textSchema = z.string().min(1).max(200)

/**
 * Dane wrażliwe przychodzą z serwera JUŻ zamaskowane – frontend nigdy nie dostaje pełnego
 * PESEL-u ani numeru rachunku. Schematy odrzucają wartości niezamaskowane, żeby błąd
 * kontraktu API (wyciek pełnych danych) nie został po cichu wyświetlony.
 */
export const maskedPeselSchema = z.string().regex(/^\d{6}•{5}$/)
/**
 * IBAN z widocznym prefiksem (kraj, suma kontrolna, 4 cyfry banku) i 4 ostatnimi cyframi,
 * środek zamaskowany grupami „••••”. Pełny PL IBAN (PLkk + 6 grup po 4 cyfry) ma 4 grupy
 * maski; system kadrowy może też skracać maskę do 3 grup (zapis z Figmy:
 * „PL61 1090 •••• •••• •••• 1234”) – oba warianty są poprawne.
 */
export const maskedBankAccountSchema = z.string().regex(/^[A-Z]{2}\d{2} \d{4} (•{4} ){3,4}\d{4}$/)

export const profileAddressSchema = z.object({
  street: textSchema,
  postalCode: z.string().regex(/^\d{2}-\d{3}$/),
  city: z.string().min(1).max(80),
})

export const profileRelationshipSchema = z.enum(['spouse', 'partner', 'child', 'parent', 'other'])

export const profileContractTypeSchema = z.enum([
  'employment-indefinite',
  'employment-fixed-term',
  'employment-probation',
  'mandate',
  'b2b',
])

export const profilePersonalSchema = z.object({
  fullName: nameSchema,
  birthDate: erpIsoDateSchema,
  pesel: maskedPeselSchema,
  residentialAddress: profileAddressSchema,
  /** `null` – adres do korespondencji taki sam jak zamieszkania. */
  correspondenceAddress: profileAddressSchema.nullable(),
  email: z.email().max(254),
  phone: erpPhoneSchema,
  bankAccount: maskedBankAccountSchema,
  /** Etykieta słownikowa z systemu kadrowego (forma gramatyczna zależy od osoby), np. „żonaty”. */
  maritalStatus: z.string().min(1).max(60),
})

export const profileEmploymentSchema = z.object({
  position: textSchema,
  department: textSchema,
  supervisorName: nameSchema.nullable(),
  hiredOn: erpIsoDateSchema,
  contractType: profileContractTypeSchema,
  /** Wymiar etatu jako ułamek, np. 1/1, 1/2, 3/4. */
  fte: z
    .object({
      numerator: z.number().int().min(1).max(16),
      denominator: z.number().int().min(1).max(16),
    })
    .refine((fte) => fte.numerator <= fte.denominator, { message: 'Wymiar etatu > 1' }),
  employeeNumber: z.string().regex(/^P-\d{5}$/),
  location: textSchema,
  annualLeaveDays: z.number().int().min(0).max(366),
})

export const profileEmergencyContactSchema = z.object({
  id: erpIdSchema,
  fullName: nameSchema,
  relationship: profileRelationshipSchema,
  phone: erpPhoneSchema,
  /** `current` – potwierdzony („Aktualny”), `outdated` – wymaga aktualizacji. */
  status: erpContactStatusSchema,
})

export const profileFamilyMemberSchema = z.object({
  id: erpIdSchema,
  fullName: nameSchema,
  relationship: profileRelationshipSchema,
  /** Data urodzenia – tylko gdy potrzebna (np. dziecko: wiek dla świadczeń); inaczej `null`. */
  birthDate: erpIsoDateSchema.nullable(),
  /** Zgłoszony do ubezpieczenia zdrowotnego. */
  insured: z.boolean(),
})

export const profileDataSchema = z.object({
  /** Chwila serwera – względem niej liczony wiek członków rodziny. */
  asOf: erpIsoDateTimeSchema,
  personal: profilePersonalSchema,
  employment: profileEmploymentSchema,
  /** `null` – brak kontaktu awaryjnego. */
  emergencyContact: profileEmergencyContactSchema.nullable(),
  familyMembers: z.array(profileFamilyMemberSchema).max(30),
})
