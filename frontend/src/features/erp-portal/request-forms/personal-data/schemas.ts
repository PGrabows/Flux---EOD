import { parseISO } from 'date-fns'
import { z } from 'zod'

import { erpIsoDateTimeSchema, erpPhoneSchema } from '../../schemas'
import {
  erpFormDictionaryItemSchema,
  erpFormDictionarySchema,
  erpProcessStepSchema,
} from '../schemas'
import { toErpLocalDay } from '../utils/clock'
import { erpUploadFilesSchema } from '../utils/files'
import { erpUnlessIssuesIn } from '../utils/schema'

/** Rodzaje zmiany (lista z serwera – kolejność jak w odpowiedzi). */
export const PERSONAL_DATA_CHANGE_KINDS = [
  'residential-address',
  'correspondence-address',
  'last-name',
  'bank-account',
  'phone',
  'email',
] as const

export type PersonalDataChangeKind = (typeof PERSONAL_DATA_CHANGE_KINDS)[number]

/** Rodzaje zmiany wypełniane polami adresu. */
export const PERSONAL_DATA_ADDRESS_KINDS = [
  'residential-address',
  'correspondence-address',
] as const satisfies readonly PersonalDataChangeKind[]

/** „Adres do korespondencji” przy zmianie adresu zamieszkania. */
export const PERSONAL_DATA_CORRESPONDENCE_MODES = ['same', 'other'] as const

/** Kraj, dla którego obowiązuje format kodu pocztowego NN-NNN. */
export const PERSONAL_DATA_DOMESTIC_COUNTRY = 'PL'

export const PERSONAL_DATA_STREET_MAX_LENGTH = 120
export const PERSONAL_DATA_CITY_MAX_LENGTH = 80
export const PERSONAL_DATA_POSTAL_CODE_MAX_LENGTH = 10
export const PERSONAL_DATA_LAST_NAME_MAX_LENGTH = 60
export const PERSONAL_DATA_EMAIL_MAX_LENGTH = 254

const POLISH_POSTAL_CODE = /^\d{2}-\d{3}$/
const FOREIGN_POSTAL_CODE = /^[A-Za-z0-9][A-Za-z0-9 -]{1,8}[A-Za-z0-9]$/
/** Litery (także z diakrytykami), spacja, łącznik i apostrof – np. „Nowak-Kowalska”. */
const LAST_NAME = /^\p{L}+(?:[ '-]\p{L}+)*$/u

const addressSchema = z.object({
  street: z.string().min(1).max(PERSONAL_DATA_STREET_MAX_LENGTH),
  postalCode: z.string().regex(POLISH_POSTAL_CODE),
  city: z.string().min(1).max(PERSONAL_DATA_CITY_MAX_LENGTH),
})

const changeKindSchema = erpFormDictionaryItemSchema.extend({
  id: z.enum(PERSONAL_DATA_CHANGE_KINDS),
  /** Zmiana wymaga dokumentu potwierdzającego (np. nazwisko – odpis aktu małżeństwa). */
  documentRequired: z.boolean(),
  /** Podpowiedź nad strefą uploadu dla tego rodzaju. */
  documentHint: z.string().min(1).max(200).optional(),
})

/**
 * Dane formularza „Zmiana danych osobowych” z serwera: rodzaje zmiany, słownik krajów,
 * obecne dane pracownika (jak w „Moich danych” – numer rachunku już zamaskowany), kroki
 * obiegu i teksty panelu „Dobrze wiedzieć”.
 */
export const personalDataFormContextSchema = z
  .object({
    asOf: erpIsoDateTimeSchema,
    changeKinds: erpFormDictionarySchema(PERSONAL_DATA_CHANGE_KINDS.length, changeKindSchema),
    countries: erpFormDictionarySchema(250),
    current: z.object({
      lastName: z.string().min(1).max(PERSONAL_DATA_LAST_NAME_MAX_LENGTH),
      residentialAddress: addressSchema,
      /** `null` – taki sam jak adres zamieszkania. */
      correspondenceAddress: addressSchema.nullable(),
      phone: erpPhoneSchema,
      email: z.email().max(PERSONAL_DATA_EMAIL_MAX_LENGTH),
      /** Zamaskowany przez serwer – frontend nie dostaje pełnego numeru. */
      bankAccount: z.string().regex(/^[A-Z]{2}\d{2} \d{4} (•{4} ){3,4}\d{4}$/),
    }),
    approvalSteps: z.array(erpProcessStepSchema).max(10),
    tips: z.array(z.string().min(1).max(300)).max(5),
  })
  .refine((context) => context.countries.some((c) => c.id === PERSONAL_DATA_DOMESTIC_COUNTRY), {
    message: 'Brak kraju domyślnego',
    path: ['countries'],
  })

export type PersonalDataFormContext = z.infer<typeof personalDataFormContextSchema>
export type PersonalDataAddress = z.infer<typeof addressSchema>

export function isPersonalDataAddressKind(kind: string): boolean {
  return (PERSONAL_DATA_ADDRESS_KINDS as readonly string[]).includes(kind)
}

/** Polski numer rachunku: 26 cyfr (opcjonalnie z prefiksem PL), spacje dozwolone. */
export function normalizeBankAccount(raw: string): string {
  const compact = raw.replace(/\s+/g, '').toUpperCase()
  return /^\d{26}$/.test(compact) ? `PL${compact}` : compact
}

/** IBAN PL: format i suma kontrolna (mod 97 = 1, ISO 13616). */
export function isValidPolishBankAccount(raw: string): boolean {
  const iban = normalizeBankAccount(raw)
  if (!/^PL\d{26}$/.test(iban)) return false
  const rearranged = `${iban.slice(4)}${iban.slice(0, 4)}`.replace(/[A-Z]/g, (letter) =>
    String(letter.charCodeAt(0) - 55),
  )
  // Reszta liczona kawałkami – liczba ma 30 cyfr (poza zakresem `number`).
  let remainder = 0
  for (const digit of rearranged) remainder = (remainder * 10 + Number(digit)) % 97
  return remainder === 1
}

/** Kod pocztowy: w Polsce NN-NNN, za granicą 3–10 znaków (litery, cyfry, spacja, łącznik). */
export function isValidPostalCode(postalCode: string, country: string): boolean {
  return country === PERSONAL_DATA_DOMESTIC_COUNTRY
    ? POLISH_POSTAL_CODE.test(postalCode)
    : FOREIGN_POSTAL_CODE.test(postalCode)
}

const normalizeText = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pl')

/**
 * Nazwisko przed walidacją i wysyłką: postać NFC (litery z klawiatur/schowka bywają rozłożone
 * na literę i znak diakrytyczny), apostrofy typograficzne → `'`, półpauza/pauza → `-` (bez
 * spacji wokół łącznika), zwinięte i przycięte spacje. Wielkość liter bez zmian (pytanie – docs).
 */
export function normalizePersonalDataLastName(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\u2018\u2019\u02BC\u00B4`]/g, "'")
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/ ?- ?/g, '-')
    .trim()
}

/** Ten sam adres (bez różnic wielkości liter i spacji). */
export function isSameAddress(a: PersonalDataAddress, b: PersonalDataAddress): boolean {
  return (
    normalizeText(a.street) === normalizeText(b.street) &&
    normalizeText(a.postalCode) === normalizeText(b.postalCode) &&
    normalizeText(a.city) === normalizeText(b.city)
  )
}

/** Pola adresu w wartościach formularza: nowy adres zamieszkania / do korespondencji. */
export const PERSONAL_DATA_ADDRESS_FIELDS = {
  residential: { street: 'street', postalCode: 'postalCode', city: 'city', country: 'country' },
  correspondence: {
    street: 'correspondenceStreet',
    postalCode: 'correspondencePostalCode',
    city: 'correspondenceCity',
    country: 'correspondenceCountry',
  },
} as const

export type PersonalDataAddressTarget = keyof typeof PERSONAL_DATA_ADDRESS_FIELDS

const text = (max: number, message: string) => z.string().trim().max(max, message)

const baseSchema = z.object({
  changeKind: z.string(),
  effectiveDate: z
    .string()
    .min(1, 'Podaj datę obowiązywania zmiany')
    .pipe(z.iso.date('Podaj poprawną datę')),
  street: text(PERSONAL_DATA_STREET_MAX_LENGTH, 'Adres może mieć najwyżej 120 znaków'),
  postalCode: text(PERSONAL_DATA_POSTAL_CODE_MAX_LENGTH, 'Podaj poprawny kod pocztowy'),
  city: text(PERSONAL_DATA_CITY_MAX_LENGTH, 'Miejscowość może mieć najwyżej 80 znaków'),
  country: z.string(),
  correspondenceMode: z.string(),
  correspondenceStreet: text(
    PERSONAL_DATA_STREET_MAX_LENGTH,
    'Adres może mieć najwyżej 120 znaków',
  ),
  correspondencePostalCode: text(
    PERSONAL_DATA_POSTAL_CODE_MAX_LENGTH,
    'Podaj poprawny kod pocztowy',
  ),
  correspondenceCity: text(
    PERSONAL_DATA_CITY_MAX_LENGTH,
    'Miejscowość może mieć najwyżej 80 znaków',
  ),
  correspondenceCountry: z.string(),
  lastName: z
    .string()
    .transform(normalizePersonalDataLastName)
    .pipe(
      z.string().max(PERSONAL_DATA_LAST_NAME_MAX_LENGTH, 'Nazwisko może mieć najwyżej 60 znaków'),
    ),
  bankAccount: text(40, 'Podaj poprawny numer rachunku'),
  phone: text(20, 'Podaj poprawny numer telefonu'),
  email: text(PERSONAL_DATA_EMAIL_MAX_LENGTH, 'Adres e-mail może mieć najwyżej 254 znaki'),
  documents: erpUploadFilesSchema,
})

type BaseValues = z.output<typeof baseSchema>
type FieldName = keyof BaseValues

/** Pola wspólne dla wszystkich rodzajów zmiany – ich reguły nie czekają na poprawny rodzaj. */
const KIND_INDEPENDENT_FIELDS: readonly FieldName[] = ['changeKind', 'effectiveDate']

interface PersonalDataRule {
  /** Pole, przy którym pokazujemy błąd. */
  field: FieldName
  /** Pola, od których reguła zależy – błąd w którymś z nich pomija regułę. */
  dependsOn?: readonly FieldName[]
  applies: (values: BaseValues) => boolean
  valid: (values: BaseValues) => boolean
  message: string
}

/**
 * Schemat wartości formularza „Zmiana danych osobowych”. Pola „Nowe dane” zależą od rodzaju
 * zmiany – reguły wymagalności i formatu działają tylko dla pól widocznych przy wybranym
 * rodzaju (ukryte pola nie blokują wysyłki). Dokument potwierdzający – wymagany, gdy rodzaj
 * ma `documentRequired`. Nazwisko – znormalizowane (`normalizePersonalDataLastName`). `now` –
 * zegar zgodny z serwerem (`createErpServerClock`, domyślnie chwila `asOf`): data obowiązywania
 * nie wcześniejsza niż „dziś” serwera. Serwer powtarza wszystkie kontrole.
 */
export function createPersonalDataFormSchema(
  context: Pick<PersonalDataFormContext, 'asOf' | 'changeKinds' | 'countries' | 'current'>,
  now: () => Date = () => parseISO(context.asOf),
) {
  const kindOf = (value: string) => context.changeKinds.find((kind) => kind.id === value)
  const isCountry = (value: string) => context.countries.some((country) => country.id === value)

  const isKind =
    (...kinds: PersonalDataChangeKind[]) =>
    (values: BaseValues) =>
      (kinds as string[]).includes(values.changeKind)
  const residential = isKind('residential-address')
  const correspondence = (values: BaseValues) =>
    values.changeKind === 'correspondence-address' ||
    (residential(values) && values.correspondenceMode === 'other')
  const filled = (field: FieldName) => (values: BaseValues) => String(values[field]) !== ''

  function addressRules(
    target: PersonalDataAddressTarget,
    applies: (values: BaseValues) => boolean,
  ): PersonalDataRule[] {
    const f = PERSONAL_DATA_ADDRESS_FIELDS[target]
    return [
      { field: f.street, applies, valid: filled(f.street), message: 'Podaj ulicę i numer domu' },
      { field: f.postalCode, applies, valid: filled(f.postalCode), message: 'Podaj kod pocztowy' },
      {
        field: f.postalCode,
        dependsOn: [f.country],
        applies: (values) =>
          applies(values) &&
          values[f.postalCode] !== '' &&
          values[f.country] === PERSONAL_DATA_DOMESTIC_COUNTRY,
        valid: (values) => isValidPostalCode(values[f.postalCode], values[f.country]),
        message: 'Podaj kod pocztowy w formacie NN-NNN',
      },
      {
        field: f.postalCode,
        dependsOn: [f.country],
        applies: (values) =>
          applies(values) &&
          values[f.postalCode] !== '' &&
          values[f.country] !== PERSONAL_DATA_DOMESTIC_COUNTRY,
        valid: (values) => isValidPostalCode(values[f.postalCode], values[f.country]),
        message: 'Podaj poprawny kod pocztowy',
      },
      { field: f.city, applies, valid: filled(f.city), message: 'Podaj miejscowość' },
      {
        field: f.country,
        applies,
        valid: (values) => isCountry(values[f.country]),
        message: 'Wybierz kraj',
      },
    ]
  }

  const rules: PersonalDataRule[] = [
    {
      field: 'changeKind',
      applies: () => true,
      valid: (values) => kindOf(values.changeKind) !== undefined,
      message: 'Wybierz rodzaj zmiany',
    },
    {
      field: 'effectiveDate',
      applies: () => true,
      valid: (values) => values.effectiveDate >= toErpLocalDay(now()),
      message: 'Data obowiązywania nie może być wcześniejsza niż dzisiejsza',
    },
    ...addressRules('residential', residential),
    {
      field: 'correspondenceMode',
      applies: residential,
      valid: (values) =>
        (PERSONAL_DATA_CORRESPONDENCE_MODES as readonly string[]).includes(
          values.correspondenceMode,
        ),
      message: 'Wybierz adres do korespondencji',
    },
    {
      field: 'street',
      dependsOn: ['postalCode', 'city', 'country'],
      applies: (values) =>
        residential(values) &&
        values.street !== '' &&
        values.postalCode !== '' &&
        values.city !== '' &&
        values.country === PERSONAL_DATA_DOMESTIC_COUNTRY,
      valid: (values) => !isSameAddress(values, context.current.residentialAddress),
      message: 'Nowy adres jest taki sam jak obecny',
    },
    ...addressRules('correspondence', correspondence),
    {
      field: 'lastName',
      applies: isKind('last-name'),
      valid: filled('lastName'),
      message: 'Podaj nowe nazwisko',
    },
    {
      field: 'lastName',
      applies: (values) => isKind('last-name')(values) && values.lastName !== '',
      valid: (values) => LAST_NAME.test(values.lastName),
      message: 'Nazwisko może zawierać tylko litery, spację, łącznik i apostrof',
    },
    {
      field: 'lastName',
      applies: (values) => isKind('last-name')(values) && LAST_NAME.test(values.lastName),
      valid: (values) => normalizeText(values.lastName) !== normalizeText(context.current.lastName),
      message: 'Nowe nazwisko jest takie samo jak obecne',
    },
    {
      field: 'bankAccount',
      applies: isKind('bank-account'),
      valid: filled('bankAccount'),
      message: 'Podaj numer rachunku',
    },
    {
      field: 'bankAccount',
      applies: (values) => isKind('bank-account')(values) && values.bankAccount !== '',
      valid: (values) => isValidPolishBankAccount(values.bankAccount),
      message: 'Podaj poprawny numer rachunku (26 cyfr, np. PL61 1090 1014 0000 0712 1981 2874)',
    },
    {
      field: 'phone',
      applies: isKind('phone'),
      valid: filled('phone'),
      message: 'Podaj numer telefonu',
    },
    {
      field: 'phone',
      applies: (values) => isKind('phone')(values) && values.phone !== '',
      valid: (values) => erpPhoneSchema.safeParse(values.phone).success,
      message: 'Podaj poprawny numer telefonu, np. +48 600 123 456',
    },
    {
      field: 'phone',
      applies: (values) =>
        isKind('phone')(values) && erpPhoneSchema.safeParse(values.phone).success,
      valid: (values) =>
        values.phone.replace(/\s/g, '') !== context.current.phone.replace(/\s/g, ''),
      message: 'Nowy numer jest taki sam jak obecny',
    },
    {
      field: 'email',
      applies: isKind('email'),
      valid: filled('email'),
      message: 'Podaj adres e-mail',
    },
    {
      field: 'email',
      applies: (values) => isKind('email')(values) && values.email !== '',
      valid: (values) => z.email().safeParse(values.email).success,
      message: 'Podaj poprawny adres e-mail',
    },
    {
      field: 'email',
      applies: (values) => isKind('email')(values) && z.email().safeParse(values.email).success,
      valid: (values) => normalizeText(values.email) !== normalizeText(context.current.email),
      message: 'Nowy adres e-mail jest taki sam jak obecny',
    },
    {
      field: 'documents',
      applies: (values) => kindOf(values.changeKind)?.documentRequired === true,
      valid: (values) => values.documents.length > 0,
      message: 'Dołącz dokument potwierdzający zmianę',
    },
  ]

  // Każda reguła działa niezależnie od błędów innych pól (wszystkie błędy naraz przy wysyłce),
  // ale pomija pola, które już mają błąd (np. za długie), i zależy od poprawnego rodzaju.
  return rules.reduce(
    (schema, rule) => {
      const watched = [rule.field, ...(rule.dependsOn ?? [])]
      if (!KIND_INDEPENDENT_FIELDS.includes(rule.field)) watched.push('changeKind')
      return schema.refine((values) => !rule.applies(values) || rule.valid(values), {
        message: rule.message,
        path: [rule.field],
        when: erpUnlessIssuesIn(...watched),
      })
    },
    baseSchema as z.ZodType<BaseValues, z.input<typeof baseSchema>>,
  )
}

export type PersonalDataFormSchema = ReturnType<typeof createPersonalDataFormSchema>
export type PersonalDataFormValues = z.input<typeof baseSchema>
export type PersonalDataFormOutput = BaseValues

/**
 * Wartości startowe: rodzaj „Adres zamieszkania” (pierwszy z listy – jak w Figmie), kraj
 * Polska, korespondencja „taki sam jak zamieszkania”; reszta pusta.
 */
export function createEmptyPersonalDataForm(
  context?: Pick<PersonalDataFormContext, 'changeKinds'>,
): PersonalDataFormValues {
  return {
    changeKind: context?.changeKinds[0]?.id ?? '',
    effectiveDate: '',
    street: '',
    postalCode: '',
    city: '',
    country: PERSONAL_DATA_DOMESTIC_COUNTRY,
    correspondenceMode: 'same',
    correspondenceStreet: '',
    correspondencePostalCode: '',
    correspondenceCity: '',
    correspondenceCountry: PERSONAL_DATA_DOMESTIC_COUNTRY,
    lastName: '',
    bankAccount: '',
    phone: '',
    email: '',
    documents: [],
  }
}
