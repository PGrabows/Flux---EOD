import { format, subYears } from 'date-fns'
import { z } from 'zod'

import { erpIsoDateTimeSchema } from '../../schemas'
import {
  erpFormDictionarySchema,
  erpFormEmployeeSchema,
  erpFormPersonSchema,
  erpProcessStepSchema,
} from '../schemas'
import { erpUploadFilesSchema } from '../utils/files'
import { erpUnlessIssuesIn } from '../utils/schema'

export const BHP_DESCRIPTION_MAX_LENGTH = 2000
export const BHP_LOCATION_MAX_LENGTH = 200

/** Priorytet alertu – od najniższego (kolejność kart i tabeli czasów reakcji). */
export const BHP_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const
export const bhpPrioritySchema = z.enum(BHP_PRIORITIES)
export type BhpPriority = z.infer<typeof bhpPrioritySchema>

/** „Czy zagrożenie nadal występuje”. */
export const BHP_ONGOING_ANSWERS = ['yes', 'no', 'unknown'] as const
/** „Czy ktoś został poszkodowany”. */
export const BHP_INJURED_ANSWERS = ['no', 'yes', 'unknown'] as const

const priorityInfoSchema = z.object({
  /** Opis na karcie priorytetu (Figma). */
  description: z.string().min(1).max(120),
  /** Przykłady w podpowiedzi „Jak poważne jest zdarzenie?”. */
  examples: z.string().min(1).max(200),
  /** „Czas reakcji wg priorytetu”, np. „do 24 godzin”. */
  reactionTime: z.string().min(1).max(40),
})

/** Numer telefonu do linku `tel:` – same cyfry (opcjonalnie „+” na początku). */
const phoneSchema = z.string().regex(/^\+?\d{2,15}$/)

/**
 * Dane formularza „Alert BHP” z serwera: chwila serwera (`asOf` – „teraz” dla kontroli daty
 * zdarzenia), zgłaszający (zalogowany pracownik), słowniki (rodzaj zdarzenia, budynek/obszar,
 * osoby), opisy i czasy reakcji priorytetów, numery alarmowe i kroki po zgłoszeniu.
 */
export const bhpAlertFormContextSchema = z.object({
  asOf: erpIsoDateTimeSchema,
  reporter: erpFormEmployeeSchema,
  eventTypes: erpFormDictionarySchema(30),
  areas: erpFormDictionarySchema(200),
  people: erpFormDictionarySchema(1000, erpFormPersonSchema, 0),
  priorities: z.record(bhpPrioritySchema, priorityInfoSchema),
  emergency: z.object({ alarmNumber: phoneSchema, inspectorExtension: phoneSchema }),
  processSteps: z.array(erpProcessStepSchema).max(10),
})

export type BhpAlertFormContext = z.infer<typeof bhpAlertFormContextSchema>
export type BhpPriorityInfo = z.infer<typeof priorityInfoSchema>

/** Część kontekstu potrzebna schematowi wartości (bez tekstów panelu). */
export type BhpAlertSchemaContext = Pick<
  BhpAlertFormContext,
  'eventTypes' | 'areas' | 'people' | 'reporter'
>

/** Lokalny dzień `yyyy-MM-dd` i godzina `HH:mm` chwili. */
export function toBhpLocalParts(date: Date): { day: string; time: string } {
  return { day: format(date, 'yyyy-MM-dd'), time: format(date, 'HH:mm') }
}

/** Najwcześniejsza dopuszczalna data zdarzenia – rok wstecz od „teraz”. */
export function getBhpMinDate(now: Date): string {
  return format(subYears(now, 1), 'yyyy-MM-dd')
}

const oneOf =
  <T extends string>(values: readonly T[]) =>
  (value: string) =>
    (values as readonly string[]).includes(value)

/**
 * Schemat wartości formularza „Alert BHP”. `now` – zegar zsynchronizowany z serwerem
 * (`createErpServerClock`); wołany przy każdej walidacji, więc formularz otwarty dłużej nie odrzuca
 * zdarzeń „sprzed chwili”. Data zdarzenia: nie w przyszłości i nie starsza niż rok; dzisiejsza
 * – godzina nie późniejsza niż teraz (błąd przy „Godzina”). Serwer powtarza kontrole.
 */
export function createBhpAlertFormSchema(context: BhpAlertSchemaContext, now: () => Date) {
  const personIds = new Set([context.reporter.id, ...context.people.map((person) => person.id)])
  const dateValid = erpUnlessIssuesIn('date', 'time')

  return z
    .object({
      eventType: z
        .string()
        .min(1, 'Wybierz rodzaj zdarzenia')
        .refine((value) => !value || context.eventTypes.some((type) => type.id === value), {
          message: 'Wybierz rodzaj zdarzenia z listy',
        }),
      description: z
        .string()
        .trim()
        .min(1, 'Opisz zdarzenie')
        .max(
          BHP_DESCRIPTION_MAX_LENGTH,
          `Opis może mieć najwyżej ${BHP_DESCRIPTION_MAX_LENGTH} znaków`,
        ),
      area: z
        .string()
        .min(1, 'Wybierz budynek lub obszar')
        .refine((value) => !value || context.areas.some((area) => area.id === value), {
          message: 'Wybierz budynek lub obszar z listy',
        }),
      location: z
        .string()
        .trim()
        .max(
          BHP_LOCATION_MAX_LENGTH,
          `Miejsce może mieć najwyżej ${BHP_LOCATION_MAX_LENGTH} znaków`,
        ),
      date: z
        .string()
        .min(1, 'Podaj datę zdarzenia')
        .pipe(z.iso.date('Podaj poprawną datę'))
        .refine((date) => date <= toBhpLocalParts(now()).day, {
          message: 'Data zdarzenia nie może być w przyszłości',
        })
        .refine((date) => date >= getBhpMinDate(now()), {
          message: 'Data zdarzenia nie może być starsza niż rok',
        }),
      time: z
        .string()
        .min(1, 'Podaj godzinę zdarzenia')
        .pipe(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Podaj poprawną godzinę')),
      ongoing: z.string().refine(oneOf(BHP_ONGOING_ANSWERS), {
        message: 'Wybierz, czy zagrożenie nadal występuje',
      }),
      priority: z.string().refine(oneOf(BHP_PRIORITIES), { message: 'Wybierz priorytet' }),
      people: z
        .array(z.string())
        .min(1, 'Dodaj co najmniej jedną osobę')
        .max(50, 'Można dodać najwyżej 50 osób')
        .refine((ids) => ids.every((id) => personIds.has(id)), {
          message: 'Wybierz osoby z listy',
        }),
      injured: z.string().refine(oneOf(BHP_INJURED_ANSWERS), {
        message: 'Wybierz, czy ktoś został poszkodowany',
      }),
      attachments: erpUploadFilesSchema,
    })
    .refine(
      (value) => {
        const current = toBhpLocalParts(now())
        return value.date !== current.day || value.time <= current.time
      },
      { message: 'Godzina zdarzenia nie może być w przyszłości', path: ['time'], when: dateValid },
    )
}

export type BhpAlertFormSchema = ReturnType<typeof createBhpAlertFormSchema>
export type BhpAlertFormValues = z.input<BhpAlertFormSchema>
export type BhpAlertFormOutput = z.output<BhpAlertFormSchema>

/** Wartości startowe: puste; zgłaszający (z serwera) od razu na liście osób. */
export function createEmptyBhpAlertForm(
  context?: Pick<BhpAlertFormContext, 'reporter'>,
): BhpAlertFormValues {
  return {
    eventType: '',
    description: '',
    area: '',
    location: '',
    date: '',
    time: '',
    ongoing: '',
    priority: '',
    people: context ? [context.reporter.id] : [],
    injured: '',
    attachments: [],
  }
}
