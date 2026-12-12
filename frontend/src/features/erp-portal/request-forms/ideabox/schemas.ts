import { z } from 'zod'

import { erpIsoDateTimeSchema } from '../../schemas'
import { erpFormDictionarySchema, erpFormEmployeeSchema, erpProcessStepSchema } from '../schemas'

export const IDEABOX_TITLE_MAX_LENGTH = 100
export const IDEABOX_TITLE_MIN_LENGTH = 5
export const IDEABOX_LOCATION_MAX_LENGTH = 150
export const IDEABOX_DESCRIPTION_MIN_LENGTH = 20
export const IDEABOX_DESCRIPTION_MAX_LENGTH = 2000
export const IDEABOX_AUDIENCE_MAX_COUNT = 10

/** Autor zgłoszenia: imiennie (zalogowany pracownik) albo anonimowo. */
export const IDEABOX_AUTHORSHIPS = ['named', 'anonymous'] as const
export type IdeaBoxAuthorship = (typeof IDEABOX_AUTHORSHIPS)[number]

/**
 * Dane formularza IdeaBox z serwera: autor (zalogowany pracownik – opcja „Imiennie – …”),
 * słowniki kategorii, osób/zespołów i spodziewanych efektów (`{ id, label }`), kroki oceny pomysłu oraz teksty
 * panelu „Dobrze wiedzieć” i podpowiedzi przy zgłoszeniu anonimowym.
 */
export const ideaBoxFormContextSchema = z.object({
  asOf: erpIsoDateTimeSchema,
  author: erpFormEmployeeSchema,
  categories: erpFormDictionarySchema(30),
  audiences: erpFormDictionarySchema(500),
  effects: erpFormDictionarySchema(30),
  evaluationSteps: z.array(erpProcessStepSchema).max(10),
  notes: z.array(z.string().min(1).max(300)).max(5),
  anonymousNote: z.string().min(1).max(300),
})

export type IdeaBoxFormContext = z.infer<typeof ideaBoxFormContextSchema>

type IdeaBoxSchemaContext = Pick<IdeaBoxFormContext, 'audiences' | 'categories' | 'effects'>

const inDictionary = (items: readonly { id: string }[]) => (id: string) =>
  items.some((item) => item.id === id)

/**
 * Schemat wartości formularza IdeaBox. Kategoria, efekt i osoby/zespoły – tylko z list
 * serwera; tytuł i opis z limitami długości (po przycięciu spacji). Serwer powtarza kontrole.
 */
export function createIdeaBoxFormSchema(context: IdeaBoxSchemaContext) {
  return z.object({
    title: z
      .string()
      .trim()
      .min(1, { error: 'Podaj krótki tytuł pomysłu', abort: true })
      .min(
        IDEABOX_TITLE_MIN_LENGTH,
        `Tytuł musi mieć co najmniej ${IDEABOX_TITLE_MIN_LENGTH} znaków`,
      )
      .max(IDEABOX_TITLE_MAX_LENGTH, `Tytuł może mieć najwyżej ${IDEABOX_TITLE_MAX_LENGTH} znaków`),
    categoryId: z
      .string()
      .min(1, 'Wybierz kategorię')
      .refine((id) => !id || inDictionary(context.categories)(id), {
        message: 'Wybierz kategorię z listy',
      }),
    location: z
      .string()
      .trim()
      .min(1, 'Podaj miejsce wdrożenia')
      .max(
        IDEABOX_LOCATION_MAX_LENGTH,
        `Miejsce wdrożenia może mieć najwyżej ${IDEABOX_LOCATION_MAX_LENGTH} znaków`,
      ),
    description: z
      .string()
      .trim()
      .min(1, { error: 'Opisz swój pomysł', abort: true })
      .min(
        IDEABOX_DESCRIPTION_MIN_LENGTH,
        `Opis musi mieć co najmniej ${IDEABOX_DESCRIPTION_MIN_LENGTH} znaków`,
      )
      .max(
        IDEABOX_DESCRIPTION_MAX_LENGTH,
        `Opis może mieć najwyżej ${IDEABOX_DESCRIPTION_MAX_LENGTH} znaków`,
      ),
    audienceIds: z
      .array(z.string())
      .min(1, 'Dodaj co najmniej jedną osobę lub zespół')
      .max(
        IDEABOX_AUDIENCE_MAX_COUNT,
        `Możesz dodać najwyżej ${IDEABOX_AUDIENCE_MAX_COUNT} osób lub zespołów`,
      )
      .refine((ids) => ids.every(inDictionary(context.audiences)), {
        message: 'Wybierz osoby lub zespoły z listy',
      })
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'Osoba lub zespół dodane więcej niż raz',
      }),
    effectId: z
      .string()
      .min(1, 'Wybierz spodziewany efekt')
      .refine((id) => !id || inDictionary(context.effects)(id), {
        message: 'Wybierz spodziewany efekt z listy',
      }),
    authorship: z.enum(IDEABOX_AUTHORSHIPS, { error: 'Wybierz autora zgłoszenia' }),
  })
}

export type IdeaBoxFormSchema = ReturnType<typeof createIdeaBoxFormSchema>
export type IdeaBoxFormValues = z.input<IdeaBoxFormSchema>
export type IdeaBoxFormOutput = z.output<IdeaBoxFormSchema>

/** Wartości startowe: autor „Imiennie” (jak w Figmie), reszta pusta. */
export function createEmptyIdeaBoxForm(): IdeaBoxFormValues {
  return {
    title: '',
    categoryId: '',
    location: '',
    description: '',
    audienceIds: [],
    effectId: '',
    authorship: 'named',
  }
}
