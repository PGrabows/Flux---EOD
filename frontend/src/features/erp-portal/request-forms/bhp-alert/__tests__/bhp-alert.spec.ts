import { describe, expect, it } from 'vitest'

import { fetchBhpAlertFormContext } from '../api'
import {
  bhpAlertFormContextSchema,
  createBhpAlertFormSchema,
  createEmptyBhpAlertForm,
} from '../schemas'
import {
  isBhpEmergency,
  toBhpAlertPayload,
  toBhpPeopleOptions,
  toBhpPriorityOptions,
  toBhpProcessSteps,
} from '../utils'

const AS_OF = new Date(2026, 10, 12, 14, 30)
const now = () => AS_OF

/** Stan z Figmy (139:572). */
const VALID = {
  eventType: 'hazard',
  description: 'Śliska podłoga przy wejściu do hali B po opadach. Brak oznakowania.',
  area: 'hall-b',
  location: 'wejście główne, przy stanowisku 12',
  date: '2026-11-12',
  time: '07:45',
  ongoing: 'yes',
  priority: 'high',
  people: ['emp-00482', 'emp-00517'],
  injured: 'no',
  attachments: [] as File[],
}

async function issuesOf(values: Record<string, unknown>, clock: () => Date = now) {
  const context = await fetchBhpAlertFormContext()
  const result = createBhpAlertFormSchema(context, clock).safeParse(values)
  return result.success
    ? []
    : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`)
}

describe('Alert BHP – dane formularza', () => {
  it('dane demo jak w Figmie: priorytety, kroki, numery alarmowe, słowniki', async () => {
    const context = await fetchBhpAlertFormContext()

    expect(context.asOf).toBe('2026-11-12T14:30:00')
    expect(context.eventTypes[0]!.label).toBe('Zagrożenie / niebezpieczna sytuacja')
    expect(context.areas.find((area) => area.id === 'hall-b')?.label).toBe('Hala B')
    expect(context.emergency).toEqual({ alarmNumber: '112', inspectorExtension: '120' })
    expect(
      toBhpPriorityOptions(context).map((p) => [p.label, p.description, p.reactionTime]),
    ).toEqual([
      ['Niski', 'uwaga, brak bezpośredniego zagrożenia', 'do 14 dni'],
      ['Średni', 'ryzyko drobnego urazu lub szkody', 'do 5 dni'],
      ['Wysoki', 'realne ryzyko urazu, wymaga szybkiej reakcji', 'do 24 godzin'],
      ['Krytyczny', 'bezpośrednie zagrożenie zdrowia lub życia', 'natychmiast'],
    ])
    expect(toBhpProcessSteps(context)).toEqual([
      { title: 'Ty — zgłoszenie alertu', description: 'po kliknięciu „Wyślij alert”' },
      { title: 'Inspektor BHP — powiadomienie', description: 'natychmiast' },
      { title: 'Działania naprawcze', description: 'odpowiedzialny i termin wg priorytetu' },
    ])
    expect(toBhpPeopleOptions(context).slice(0, 2)).toEqual([
      { value: 'emp-00482', label: 'Jan Kowalski (zgłaszający)' },
      { value: 'emp-00517', label: 'Piotr Nowak' },
    ])
  })

  it('schemat danych odrzuca niepoprawną odpowiedź', async () => {
    const context = await fetchBhpAlertFormContext()
    const withoutLow = Object.fromEntries(
      Object.entries(context.priorities).filter(([priority]) => priority !== 'low'),
    )
    expect(
      bhpAlertFormContextSchema.safeParse({ ...context, priorities: withoutLow }).success,
    ).toBe(false)
    expect(
      bhpAlertFormContextSchema.safeParse({
        ...context,
        areas: [context.areas[0], context.areas[0]],
      }).success,
    ).toBe(false)
    expect(
      bhpAlertFormContextSchema.safeParse({
        ...context,
        emergency: { alarmNumber: 'javascript:alert(1)', inspectorExtension: '120' },
      }).success,
    ).toBe(false)
    expect(
      bhpAlertFormContextSchema.safeParse({ ...context, asOf: '2026-11-12T14:30:00Z' }).success,
    ).toBe(false)
  })
})

describe('Alert BHP – schemat wartości', () => {
  it('stan z Figmy jest poprawny', async () => {
    expect(await issuesOf(VALID)).toEqual([])
  })

  it('pusty formularz – komunikaty wymaganych pól', async () => {
    const context = await fetchBhpAlertFormContext()
    expect(await issuesOf(createEmptyBhpAlertForm(context))).toEqual([
      'eventType: Wybierz rodzaj zdarzenia',
      'description: Opisz zdarzenie',
      'area: Wybierz budynek lub obszar',
      'date: Podaj datę zdarzenia',
      'time: Podaj godzinę zdarzenia',
      'ongoing: Wybierz, czy zagrożenie nadal występuje',
      'priority: Wybierz priorytet',
      'injured: Wybierz, czy ktoś został poszkodowany',
    ])
  })

  it('data i godzina zdarzenia nie mogą być w przyszłości względem „teraz” (asOf)', async () => {
    expect(await issuesOf({ ...VALID, date: '2026-11-13' })).toEqual([
      'date: Data zdarzenia nie może być w przyszłości',
    ])
    expect(await issuesOf({ ...VALID, time: '14:31' })).toEqual([
      'time: Godzina zdarzenia nie może być w przyszłości',
    ])
    expect(await issuesOf({ ...VALID, time: '14:30' })).toEqual([])
    // Wczoraj o późnej godzinie – poprawne.
    expect(await issuesOf({ ...VALID, date: '2026-11-11', time: '23:59' })).toEqual([])
    expect(await issuesOf({ ...VALID, date: '2025-11-11' })).toEqual([
      'date: Data zdarzenia nie może być starsza niż rok',
    ])
    expect(await issuesOf({ ...VALID, time: '7:45' })).toEqual(['time: Podaj poprawną godzinę'])
  })

  it('wartości spoza słowników, za długie teksty i obce osoby są odrzucane', async () => {
    expect(
      await issuesOf({
        ...VALID,
        eventType: 'x',
        area: 'hall-z',
        priority: 'urgent',
        ongoing: 'maybe',
        people: ['emp-99999'],
        location: 'a'.repeat(201),
        description: '   ',
      }),
    ).toEqual([
      'eventType: Wybierz rodzaj zdarzenia z listy',
      'description: Opisz zdarzenie',
      'area: Wybierz budynek lub obszar z listy',
      'location: Miejsce może mieć najwyżej 200 znaków',
      'ongoing: Wybierz, czy zagrożenie nadal występuje',
      'priority: Wybierz priorytet',
      'people: Wybierz osoby z listy',
    ])
    expect(await issuesOf({ ...VALID, people: [] })).toEqual([
      'people: Dodaj co najmniej jedną osobę',
    ])
  })

  it('wartości startowe: puste, zgłaszający na liście osób', async () => {
    const context = await fetchBhpAlertFormContext()
    expect(createEmptyBhpAlertForm(context).people).toEqual(['emp-00482'])
    expect(createEmptyBhpAlertForm().people).toEqual([])
  })
})

describe('Alert BHP – utils', () => {
  it('wyróżnienie 112: priorytet „Krytyczny” albo poszkodowani', () => {
    expect(isBhpEmergency({ priority: 'critical', injured: 'no' })).toBe(true)
    expect(isBhpEmergency({ priority: 'low', injured: 'yes' })).toBe(true)
    expect(isBhpEmergency({ priority: 'high', injured: 'unknown' })).toBe(false)
  })

  it('dane wysyłki: bez plików w wartościach, chwila zdarzenia lokalnie', () => {
    const file = new File(['x'], 'zdjecie.jpg', { type: 'image/jpeg' })
    const payload = toBhpAlertPayload({ ...VALID, attachments: [file] })
    expect(payload.files).toEqual([file])
    expect(payload.values).not.toHaveProperty('attachments')
    expect(payload.values.observedAt).toBe('2026-11-12T07:45:00')
  })
})
