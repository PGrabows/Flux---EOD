import { describe, expect, it } from 'vitest'

import { fetchPersonalDataFormContext } from '../api'
import {
  createEmptyPersonalDataForm,
  createPersonalDataFormSchema,
  isValidPolishBankAccount,
  isValidPostalCode,
  normalizeBankAccount,
  normalizePersonalDataLastName,
  personalDataFormContextSchema,
} from '../schemas'
import {
  formatPostalCodeInput,
  getPersonalDataCurrentValue,
  getPersonalDataDocumentInfo,
  toChangeKindOptions,
  toPersonalDataApprovalSteps,
  toPersonalDataSubmission,
} from '../utils'

/** Wypełniony formularz z Figmy (adres zamieszkania). */
const FIGMA_VALUES = {
  ...createEmptyPersonalDataForm(),
  changeKind: 'residential-address',
  effectiveDate: '2026-12-01',
  street: 'ul. Słoneczna 8/15',
  postalCode: '31-234',
  city: 'Kraków',
}

const VALID_IBAN = 'PL61 1090 1014 0000 0712 1981 2874'

async function issuesOf(values: Record<string, unknown>) {
  const context = await fetchPersonalDataFormContext()
  const result = createPersonalDataFormSchema(context).safeParse(values)
  return result.success
    ? []
    : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`)
}

describe('Zmiana danych osobowych – dane formularza', () => {
  it('dane demo: rodzaje zmiany, obecny adres, kroki i teksty z Figmy', async () => {
    const context = await fetchPersonalDataFormContext()

    expect(toChangeKindOptions(context).map((option) => option.label)).toEqual([
      'Adres zamieszkania',
      'Adres do korespondencji',
      'Nazwisko',
      'Numer rachunku bankowego',
      'Numer telefonu',
      'Adres e-mail',
    ])
    expect(getPersonalDataCurrentValue('residential-address', context.current)).toBe(
      'ul. Leśna 12/4, 30-001 Kraków',
    )
    expect(getPersonalDataCurrentValue('correspondence-address', context.current)).toBe(
      'Taki sam jak adres zamieszkania',
    )
    expect(getPersonalDataCurrentValue('', context.current)).toBeNull()
    expect(toPersonalDataApprovalSteps(context)).toEqual([
      { title: 'Ty — złożenie wniosku', description: 'po kliknięciu „Złóż wniosek”' },
      { title: 'Dział kadr — weryfikacja zmiany', description: 'ok. 3 dni' },
    ])
    expect(context.tips[0]).toMatch(/^Zmiana adresu nie wymaga dokumentu\./)
    expect(getPersonalDataDocumentInfo('residential-address', context)).toMatchObject({
      required: false,
      aside: 'opcjonalnie',
    })
    expect(getPersonalDataDocumentInfo('last-name', context)).toMatchObject({
      required: true,
      aside: 'wymagane',
    })
  })

  it('schemat danych odrzuca niepoprawną odpowiedź', async () => {
    const context = await fetchPersonalDataFormContext()
    const parse = (patch: Record<string, unknown>) =>
      personalDataFormContextSchema.safeParse({ ...context, ...patch }).success

    expect(parse({})).toBe(true)
    expect(parse({ changeKinds: [] })).toBe(false)
    expect(parse({ changeKinds: [context.changeKinds[0], context.changeKinds[0]] })).toBe(false)
    expect(parse({ countries: [{ id: 'DE', label: 'Niemcy' }] })).toBe(false)
    // Pełny (niezamaskowany) numer rachunku – błąd kontraktu API.
    expect(
      parse({ current: { ...context.current, bankAccount: 'PL61109010140000071219812874' } }),
    ).toBe(false)
  })
})

describe('Zmiana danych osobowych – walidacja', () => {
  it('stan z Figmy jest poprawny', async () => {
    expect(await issuesOf(FIGMA_VALUES)).toEqual([])
  })

  it('pusty formularz adresu: błędy wymaganych pól (wszystkie naraz)', async () => {
    expect(
      await issuesOf(createEmptyPersonalDataForm(await fetchPersonalDataFormContext())),
    ).toEqual([
      'effectiveDate: Podaj datę obowiązywania zmiany',
      'street: Podaj ulicę i numer domu',
      'postalCode: Podaj kod pocztowy',
      'city: Podaj miejscowość',
    ])
    expect(await issuesOf(createEmptyPersonalDataForm())).toContain(
      'changeKind: Wybierz rodzaj zmiany',
    )
  })

  it('kod pocztowy NN-NNN w Polsce, format ogólny za granicą', async () => {
    expect(await issuesOf({ ...FIGMA_VALUES, postalCode: '31234' })).toEqual([
      'postalCode: Podaj kod pocztowy w formacie NN-NNN',
    ])
    expect(await issuesOf({ ...FIGMA_VALUES, country: 'DE', postalCode: '10115' })).toEqual([])
    expect(await issuesOf({ ...FIGMA_VALUES, country: 'DE', postalCode: '!' })).toEqual([
      'postalCode: Podaj poprawny kod pocztowy',
    ])
    expect(await issuesOf({ ...FIGMA_VALUES, country: 'XX' })).toEqual(['country: Wybierz kraj'])
    expect(isValidPostalCode('30-001', 'PL')).toBe(true)
    expect(isValidPostalCode('30001', 'PL')).toBe(false)
    expect(formatPostalCodeInput('31234', 'PL')).toBe('31-234')
    expect(formatPostalCodeInput('3a1', 'PL')).toBe('31')
    expect(formatPostalCodeInput('SW1A 1AA', 'GB')).toBe('SW1A 1AA')
  })

  it('data obowiązywania nie wcześniejsza niż dziś (asOf 2026-11-12)', async () => {
    expect(await issuesOf({ ...FIGMA_VALUES, effectiveDate: '2026-11-11' })).toEqual([
      'effectiveDate: Data obowiązywania nie może być wcześniejsza niż dzisiejsza',
    ])
    expect(await issuesOf({ ...FIGMA_VALUES, effectiveDate: '2026-11-12' })).toEqual([])
  })

  it('nowy adres taki sam jak obecny – błąd przy ulicy', async () => {
    expect(
      await issuesOf({
        ...FIGMA_VALUES,
        street: ' UL. Leśna  12/4 ',
        postalCode: '30-001',
        city: 'kraków',
      }),
    ).toEqual(['street: Nowy adres jest taki sam jak obecny'])
  })

  it('inny adres do korespondencji – wymagane pola korespondencji', async () => {
    const values = { ...FIGMA_VALUES, correspondenceMode: 'other' }
    expect(await issuesOf(values)).toEqual([
      'correspondenceStreet: Podaj ulicę i numer domu',
      'correspondencePostalCode: Podaj kod pocztowy',
      'correspondenceCity: Podaj miejscowość',
    ])
    expect(
      await issuesOf({
        ...values,
        correspondenceStreet: 'ul. Długa 5',
        correspondencePostalCode: '31-147',
        correspondenceCity: 'Kraków',
      }),
    ).toEqual([])
  })

  it('pola innych rodzajów nie blokują wysyłki (ukryte)', async () => {
    expect(
      await issuesOf({ ...FIGMA_VALUES, lastName: '123', email: 'x', correspondenceCity: '' }),
    ).toEqual([])
  })

  it('nazwisko: wymagane, format, różne od obecnego, dokument wymagany', async () => {
    const base = {
      ...createEmptyPersonalDataForm(),
      changeKind: 'last-name',
      effectiveDate: '2026-12-01',
    }
    expect(await issuesOf(base)).toEqual([
      'lastName: Podaj nowe nazwisko',
      'documents: Dołącz dokument potwierdzający zmianę',
    ])
    const file = new File(['%PDF'], 'akt.pdf', { type: 'application/pdf' })
    expect(await issuesOf({ ...base, lastName: 'Nowak-Kowalska', documents: [file] })).toEqual([])
    expect(await issuesOf({ ...base, lastName: 'Nowak1', documents: [file] })).toEqual([
      'lastName: Nazwisko może zawierać tylko litery, spację, łącznik i apostrof',
    ])
    expect(await issuesOf({ ...base, lastName: 'kowalski', documents: [file] })).toEqual([
      'lastName: Nowe nazwisko jest takie samo jak obecne',
    ])
  })

  it('nazwisko: normalizacja przed walidacją (NFC, apostrof, łącznik, spacje)', async () => {
    expect(normalizePersonalDataLastName('  Nowak\u2013Kowalska ')).toBe('Nowak-Kowalska')
    expect(normalizePersonalDataLastName('Nowak \u2014 Kowalska')).toBe('Nowak-Kowalska')
    expect(normalizePersonalDataLastName('O\u2019Brien')).toBe("O'Brien")
    expect(normalizePersonalDataLastName('Van   der  Berg')).toBe('Van der Berg')
    // „Wiśniewska” zapisana rozłożonym „s” + U+0301 (np. wklejona z PDF/macOS).
    const decomposed = 'Wis\u0301niewska'
    expect(decomposed).not.toBe('Wiśniewska')
    expect(normalizePersonalDataLastName(decomposed)).toBe('Wiśniewska')

    const file = new File(['%PDF'], 'akt.pdf', { type: 'application/pdf' })
    const base = {
      ...createEmptyPersonalDataForm(),
      changeKind: 'last-name',
      effectiveDate: '2026-12-01',
      documents: [file],
    }
    expect(await issuesOf({ ...base, lastName: decomposed })).toEqual([])
    expect(await issuesOf({ ...base, lastName: 'O\u2019Brien' })).toEqual([])
    expect(await issuesOf({ ...base, lastName: ' Nowak\u2013Kowalska ' })).toEqual([])
    // Po normalizacji to obecne nazwisko.
    expect(await issuesOf({ ...base, lastName: '  Kowalski  ' })).toEqual([
      'lastName: Nowe nazwisko jest takie samo jak obecne',
    ])

    const schema = createPersonalDataFormSchema(await fetchPersonalDataFormContext())
    const parsed = schema.parse({ ...base, lastName: 'Wis\u0301niewska\u2013O\u2019Brien' })
    expect(toPersonalDataSubmission(parsed).newData).toEqual({
      kind: 'last-name',
      lastName: "Wiśniewska-O'Brien",
    })
  })

  it('data obowiązywania: nie wcześniej niż „dziś” zegara serwera', async () => {
    const context = await fetchPersonalDataFormContext()
    const values = { ...FIGMA_VALUES, effectiveDate: '2026-11-12' }
    expect(createPersonalDataFormSchema(context).safeParse(values).success).toBe(true)
    // Formularz otwarty przez północ – „dziś” to już 13 listopada.
    const nextDay = () => new Date(2026, 10, 13, 0, 5)
    const result = createPersonalDataFormSchema(context, nextDay).safeParse(values)
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      'Data obowiązywania nie może być wcześniejsza niż dzisiejsza',
    ])
  })

  it('rachunek: IBAN PL z sumą kontrolną, normalizacja', async () => {
    const base = {
      ...createEmptyPersonalDataForm(),
      changeKind: 'bank-account',
      effectiveDate: '2026-12-01',
    }
    expect(await issuesOf({ ...base, bankAccount: VALID_IBAN })).toEqual([])
    expect(await issuesOf({ ...base, bankAccount: '61109010140000071219812875' })).toEqual([
      'bankAccount: Podaj poprawny numer rachunku (26 cyfr, np. PL61 1090 1014 0000 0712 1981 2874)',
    ])
    expect(isValidPolishBankAccount('61109010140000071219812874')).toBe(true)
    expect(isValidPolishBankAccount('DE89370400440532013000')).toBe(false)
    expect(normalizeBankAccount(' 61 1090 1014 0000 0712 1981 2874')).toBe(
      'PL61109010140000071219812874',
    )
  })

  it('telefon i e-mail: format i różne od obecnych', async () => {
    const base = { ...createEmptyPersonalDataForm(), effectiveDate: '2026-12-01' }
    expect(await issuesOf({ ...base, changeKind: 'phone', phone: 'abc' })).toEqual([
      'phone: Podaj poprawny numer telefonu, np. +48 600 123 456',
    ])
    expect(await issuesOf({ ...base, changeKind: 'phone', phone: '+48600123456' })).toEqual([
      'phone: Nowy numer jest taki sam jak obecny',
    ])
    expect(await issuesOf({ ...base, changeKind: 'phone', phone: '+48 601 000 111' })).toEqual([])
    expect(await issuesOf({ ...base, changeKind: 'email', email: 'jan@' })).toEqual([
      'email: Podaj poprawny adres e-mail',
    ])
    expect(
      await issuesOf({ ...base, changeKind: 'email', email: 'Jan.Kowalski@fluxis.pl' }),
    ).toEqual(['email: Nowy adres e-mail jest taki sam jak obecny'])
  })
})

describe('Zmiana danych osobowych – dane wysyłki', () => {
  it('tylko pola wybranego rodzaju', async () => {
    const schema = createPersonalDataFormSchema(await fetchPersonalDataFormContext())
    expect(toPersonalDataSubmission(schema.parse({ ...FIGMA_VALUES, lastName: 'X' }))).toEqual({
      changeKind: 'residential-address',
      effectiveDate: '2026-12-01',
      newData: {
        kind: 'residential-address',
        address: {
          street: 'ul. Słoneczna 8/15',
          postalCode: '31-234',
          city: 'Kraków',
          country: 'PL',
        },
        correspondenceAddress: null,
      },
    })
    const bank = schema.parse({
      ...createEmptyPersonalDataForm(),
      changeKind: 'bank-account',
      effectiveDate: '2026-12-01',
      bankAccount: VALID_IBAN,
    })
    expect(toPersonalDataSubmission(bank).newData).toEqual({
      kind: 'bank-account',
      bankAccount: 'PL61109010140000071219812874',
    })
  })
})
