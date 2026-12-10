import type { z } from 'zod'

import type { ErpLabeledValue, ErpListEntry } from '../types'
import type {
  profileAddressSchema,
  profileContractTypeSchema,
  profileDataSchema,
  profileEmergencyContactSchema,
  profileFamilyMemberSchema,
  profileRelationshipSchema,
} from './schemas'

export type ProfileData = z.infer<typeof profileDataSchema>
export type ProfileAddress = z.infer<typeof profileAddressSchema>
export type ProfileRelationship = z.infer<typeof profileRelationshipSchema>
export type ProfileContractType = z.infer<typeof profileContractTypeSchema>
export type ProfileEmergencyContact = z.infer<typeof profileEmergencyContactSchema>
export type ProfileFamilyMember = z.infer<typeof profileFamilyMemberSchema>

/** Pole listy opisów (`<dt>` etykieta / `<dd>` wartość). */
export type ProfileField = ErpLabeledValue

/** Dane „Moje dane” przygotowane do wyświetlenia. */
export interface ProfileViewModel {
  personal: ProfileField[]
  employment: ProfileField[]
  emergencyContact: ErpListEntry | null
  familyMembers: ErpListEntry[]
}
