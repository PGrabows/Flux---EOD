import { describe, expect, it } from 'vitest'

import { fetchIdeaBoxFormContext } from '../api'
import {
  createEmptyIdeaBoxForm,
  createIdeaBoxFormSchema,
  IDEABOX_TITLE_MAX_LENGTH,
  ideaBoxFormContextSchema,
} from '../schemas'
import { toErpFormOptions } from '../../utils/options'
import {
  toIdeaBoxAuthorshipOptions,
  toIdeaBoxEvaluationSteps,
  toIdeaBoxPayloadValues,
} from '../utils'

/** Wartości z Figmy (139:174). */
const VALID = {
  title: 'Automatyczne przypomnienia o zamówieniach wewnętrznych',
  categoryId: 'processes',
  location: 'Dział zakupów, biuro w Krakowie',
  description:
    'Obecnie zamówienia wewnętrzne wymagają ręcznego przypominania osobom akceptującym. Proponuję automatyczne powiadomienia po 2 dniach bez reakcji.',
  audienceIds: ['team-purchasing', 'team-finance', 'group-approvers'],
  effectId: 'time-saving',
  authorship: 'named',
}

async function issuesOf(values: Record<string, unknown>) {
  const result = createIdeaBoxFormSchema(await fetchIdeaBoxFormContext()).safeParse(values)
  return result.success
    ? []
    : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`)
}

describe('IdeaBox – dane formularza', () => {
  it('dane demo jak w Figmie: kategoria, chipy, efekt, autor, kroki oceny, panel', async () => {
    const context = await fetchIdeaBoxFormContext()

    expect(toErpFormOptions(context.categories)[0]).toEqual({
      value: 'processes',
      label: 'Procesy i organizacja',
    })
    expect(
      toErpFormOptions(context.audiences)
        .filter((option) => VALID.audienceIds.includes(option.value))
        .map((option) => option.label),
    ).toEqual(['Dział zakupów', 'Finanse', 'Osoby akceptujące'])
    expect(toErpFormOptions(context.effects)[0]?.label).toBe('Oszczędność czasu')
    expect(toIdeaBoxAuthorshipOptions(context).map((option) => option.label)).toEqual([
      'Imiennie – Jan Kowalski',
      'Anonimowo',
    ])
    expect(toIdeaBoxEvaluationSteps(context)).toEqual([
      { title: 'Ty — zgłoszenie pomysłu', description: 'po kliknięciu „Wyślij pomysł”' },
      { title: 'Koordynator IdeaBox — wstępna ocena', description: 'ok. 5 dni roboczych' },
      { title: 'Komisja IdeaBox — decyzja', description: 'posiedzenie raz w miesiącu' },
    ])
    expect(context.notes).toHaveLength(2)
  })

  it('schemat danych odrzuca niepoprawną odpowiedź', async () => {
    const context = await fetchIdeaBoxFormContext()
    expect(ideaBoxFormContextSchema.safeParse({ ...context, categories: [] }).success).toBe(false)
    expect(
      ideaBoxFormContextSchema.safeParse({
        ...context,
        effects: [context.effects[0], context.effects[0]],
      }).success,
    ).toBe(false)
    expect(
      ideaBoxFormContextSchema.safeParse({ ...context, author: { id: '', name: 'X' } }).success,
    ).toBe(false)
    expect(
      ideaBoxFormContextSchema.safeParse({ ...context, asOf: '2026-11-12T14:30:00Z' }).success,
    ).toBe(false)
  })

  it('wartości startowe: autor „Imiennie”, reszta pusta', () => {
    expect(createEmptyIdeaBoxForm()).toEqual({
      title: '',
      categoryId: '',
      location: '',
      description: '',
      audienceIds: [],
      effectId: '',
      authorship: 'named',
    })
  })
})

describe('IdeaBox – walidacja', () => {
  it('wartości z Figmy są poprawne', async () => {
    expect(await issuesOf(VALID)).toEqual([])
    expect(await issuesOf({ ...VALID, authorship: 'anonymous' })).toEqual([])
  })

  it('pusty formularz – komunikaty wymaganych pól', async () => {
    expect(await issuesOf(createEmptyIdeaBoxForm())).toEqual([
      'title: Podaj krótki tytuł pomysłu',
      'categoryId: Wybierz kategorię',
      'location: Podaj miejsce wdrożenia',
      'description: Opisz swój pomysł',
      'audienceIds: Dodaj co najmniej jedną osobę lub zespół',
      'effectId: Wybierz spodziewany efekt',
    ])
  })

  it('limity długości (po przycięciu spacji) i wartości spoza słowników', async () => {
    expect(await issuesOf({ ...VALID, title: '   abc   ' })).toEqual([
      'title: Tytuł musi mieć co najmniej 5 znaków',
    ])
    expect(await issuesOf({ ...VALID, title: 'x'.repeat(IDEABOX_TITLE_MAX_LENGTH + 1) })).toEqual([
      'title: Tytuł może mieć najwyżej 100 znaków',
    ])
    expect(await issuesOf({ ...VALID, description: 'Za krótko' })).toEqual([
      'description: Opis musi mieć co najmniej 20 znaków',
    ])
    expect(await issuesOf({ ...VALID, location: '   ' })).toEqual([
      'location: Podaj miejsce wdrożenia',
    ])
    expect(
      await issuesOf({
        ...VALID,
        categoryId: 'nope',
        effectId: 'nope',
        audienceIds: ['team-hr', 'nope'],
        authorship: 'someone',
      }),
    ).toEqual([
      'categoryId: Wybierz kategorię z listy',
      'audienceIds: Wybierz osoby lub zespoły z listy',
      'effectId: Wybierz spodziewany efekt z listy',
      'authorship: Wybierz autora zgłoszenia',
    ])
    expect(await issuesOf({ ...VALID, audienceIds: ['team-hr', 'team-hr'] })).toEqual([
      'audienceIds: Osoba lub zespół dodane więcej niż raz',
    ])
  })
})

describe('IdeaBox – utils', () => {
  it('dane wysyłki (anonimowo – bez autora)', async () => {
    const context = await fetchIdeaBoxFormContext()

    const output = createIdeaBoxFormSchema(context).parse({ ...VALID, title: ` ${VALID.title} ` })
    expect(toIdeaBoxPayloadValues(output, context)).toEqual({
      ...VALID,
      authorId: 'emp-00482',
    })
    expect(
      toIdeaBoxPayloadValues({ ...output, authorship: 'anonymous' }, context).authorId,
    ).toBeNull()
  })
})
