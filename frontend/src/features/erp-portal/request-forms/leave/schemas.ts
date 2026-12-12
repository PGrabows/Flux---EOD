import { z } from 'zod'

import {
  erpAbsenceTypeSchema,
  erpHolidaySchema,
  erpIsoDateTimeSchema,
  erpYearSchema,
} from '../../schemas'
import { countErpWorkdays } from '../../utils/workdays'
import {
  erpFormDictionaryItemSchema,
  erpFormDictionarySchema,
  erpFormPersonSchema,
  erpProcessStepSchema,
} from '../schemas'
import { erpUnlessIssuesIn } from '../utils/schema'

export const LEAVE_NOTES_MAX_LENGTH = 500

/** Rodzaje urlopu pomniejszające saldo urlopu wypoczynkowego (na żądanie jest jego częścią). */
export const LEAVE_BALANCE_TYPES = ['annual', 'on-demand'] as const satisfies readonly z.infer<
  typeof erpAbsenceTypeSchema
>[]

/** Pracownik (zastępca, przełożony) – z działem: „Piotr Nowak, Finanse”. */
const employeeSchema = erpFormPersonSchema.required({ department: true })

/** Rodzaj urlopu – `id` to rodzaj nieobecności (saldo, kalendarz Nieobecności). */
const leaveTypeSchema = erpFormDictionaryItemSchema.extend({ id: erpAbsenceTypeSchema })

/**
 * Dane formularza urlopu z serwera: saldo (jak w Nieobecnościach), dostępne rodzaje urlopu,
 * możliwi zastępcy, osoba akceptująca (przełożony – „auto”), kroki obiegu i dni ustawowo
 * wolne (liczba dni roboczych).
 */
export const leaveFormContextSchema = z.object({
  asOf: erpIsoDateTimeSchema,
  balance: z.object({
    year: erpYearSchema,
    availableDays: z.number().int().min(0).max(366),
  }),
  leaveTypes: erpFormDictionarySchema(10, leaveTypeSchema),
  substitutes: erpFormDictionarySchema(500, employeeSchema, 0),
  approver: employeeSchema,
  approvalSteps: z.array(erpProcessStepSchema).max(10),
  holidays: z.array(erpHolidaySchema).max(200),
})

export type LeaveFormContext = z.infer<typeof leaveFormContextSchema>
export type LeaveFormEmployee = z.infer<typeof employeeSchema>

/** Czy rodzaj urlopu zmniejsza saldo urlopu wypoczynkowego. */
export function isLeaveBalanceType(type: string): boolean {
  return (LEAVE_BALANCE_TYPES as readonly string[]).includes(type)
}

/** Data `yyyy-MM-dd` z pola daty (puste – komunikat „Podaj …”). */
const requiredDate = (message: string) =>
  z.string().min(1, message).pipe(z.iso.date('Podaj poprawną datę'))

/**
 * Schemat wartości formularza „Wniosek urlopowy”. Reguły zależne od danych serwera:
 * rodzaj urlopu i zastępca z list, data do ≥ data od, okres z co najmniej jednym dniem
 * roboczym, nie dłuższy niż rok, a urlop wypoczynkowy – nie ponad dostępne saldo. Błędy
 * zakresu dat – przy polu „Data do”. Serwer powtarza wszystkie kontrole (saldo liczą kadry).
 */
export function createLeaveFormSchema(
  context: Pick<LeaveFormContext, 'balance' | 'holidays' | 'leaveTypes' | 'substitutes'>,
) {
  const datesValid = erpUnlessIssuesIn('startDate', 'endDate')
  const workdaysOf = (value: { startDate: string; endDate: string }) =>
    countErpWorkdays(value.startDate, value.endDate, context.holidays)

  return z
    .object({
      leaveType: z
        .string()
        .refine((type) => context.leaveTypes.some((leaveType) => leaveType.id === type), {
          message: 'Wybierz rodzaj urlopu',
        }),
      startDate: requiredDate('Podaj datę rozpoczęcia urlopu'),
      endDate: requiredDate('Podaj datę zakończenia urlopu'),
      substituteId: z
        .string()
        .min(1, 'Wybierz zastępcę')
        .refine((id) => !id || context.substitutes.some((employee) => employee.id === id), {
          message: 'Wybierz zastępcę z listy',
        }),
      notes: z
        .string()
        .trim()
        .max(LEAVE_NOTES_MAX_LENGTH, `Uwagi mogą mieć najwyżej ${LEAVE_NOTES_MAX_LENGTH} znaków`),
    })
    .refine((value) => value.endDate >= value.startDate, {
      message: 'Data do nie może być wcześniejsza niż data od',
      path: ['endDate'],
      when: datesValid,
    })
    .refine((value) => value.endDate < value.startDate || workdaysOf(value) !== null, {
      message: 'Okres urlopu może obejmować najwyżej rok',
      path: ['endDate'],
      when: datesValid,
    })
    .refine((value) => workdaysOf(value) !== 0, {
      message: 'Wybrany okres nie obejmuje dni roboczych',
      path: ['endDate'],
      when: datesValid,
    })
    .refine(
      (value) =>
        !isLeaveBalanceType(value.leaveType) ||
        (workdaysOf(value) ?? 0) <= context.balance.availableDays,
      {
        message: `Wniosek przekracza dostępne saldo urlopu (${context.balance.availableDays} dni)`,
        path: ['endDate'],
        when: datesValid,
      },
    )
}

export type LeaveFormSchema = ReturnType<typeof createLeaveFormSchema>
export type LeaveFormValues = z.input<LeaveFormSchema>

/** Wartości startowe: rodzaj „Urlop wypoczynkowy” (najczęstszy), reszta pusta. */
export function createEmptyLeaveForm(
  context?: Pick<LeaveFormContext, 'leaveTypes'>,
): LeaveFormValues {
  const leaveTypes = context?.leaveTypes.map((type) => type.id) ?? []
  return {
    leaveType: leaveTypes.includes('annual') ? 'annual' : (leaveTypes[0] ?? ''),
    startDate: '',
    endDate: '',
    substituteId: '',
    notes: '',
  }
}
