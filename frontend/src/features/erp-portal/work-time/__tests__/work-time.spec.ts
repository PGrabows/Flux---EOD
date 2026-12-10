import { describe, expect, it } from 'vitest'

import { differenceInMinutes, parseISO } from 'date-fns'

import rawWorkWeek from '../../mocks/work-week.json'
import { fetchErpWorkTime } from '../api'
import rawWorkTimeOnly from '../mocks/work-time.json'
import { workTimeDataSchema, workTimeEntrySchema } from '../schemas'
import type { WorkTimeData } from '../types'
import {
  formatWorkTimeClock,
  formatWorkTimeDay,
  getWorkTimeCsvFileName,
  getWorkTimeKpis,
  getWorkTimeMonthSummary,
  toCsvField,
  toWorkTimeCsv,
  toWorkTimeViewModel,
} from '../utils'

/** Dane demo jak z API: ewidencja + wspólny tydzień pracy. */
const rawWorkTime = { ...rawWorkTimeOnly, workWeek: rawWorkWeek }
const data = () => workTimeDataSchema.parse(rawWorkTime)

describe('Czas pracy ERP – dane demo', () => {
  it('model widoku odpowiada Figmie', async () => {
    const view = toWorkTimeViewModel(await fetchErpWorkTime())

    expect(view.timesheetTitle).toBe('Ewidencja – listopad 2026')
    expect(
      view.kpis.map(({ label, value, description, tone }) => [label, value, description, tone]),
    ).toEqual([
      ['Przepracowano w listopadzie', '62 h 30 min', 'z 64 h wymiaru do dziś', 'blue'],
      ['Pozostało do wymiaru', '97 h 30 min', '12 dni roboczych do końca miesiąca', 'violet'],
      ['Nadgodziny', '1 h', '2 lis · do odbioru lub wypłaty', 'amber'],
      ['Wnioski o korektę', '0', 'brak oczekujących', 'green'],
    ])

    expect(
      view.rows.map((r) => [
        r.dateLabel,
        r.clockIn,
        r.clockOut,
        r.breakLabel,
        r.workedLabel,
        r.status,
      ]),
    ).toEqual([
      ['Cz 12 lis', '08:00', 'w toku', '0:30', '6:00', 'W toku'],
      ['Śr 11 lis', '—', '—', '—', '—', 'Święto Niepodległości'],
      ['Wt 10 lis', '08:30', '16:30', '0:30', '7:30', 'Zatwierdzony'],
      ['Pn 9 lis', '08:00', '16:30', '0:30', '8:00', 'Zatwierdzony'],
      ['Pt 6 lis', '08:00', '16:30', '0:30', '8:00', 'Zatwierdzony'],
      ['Cz 5 lis', '08:00', '16:30', '0:30', '8:00', 'Zatwierdzony'],
      ['Śr 4 lis', '08:00', '16:30', '0:30', '8:00', 'Zatwierdzony'],
      ['Wt 3 lis', '08:00', '16:30', '0:30', '8:00', 'Zatwierdzony'],
      ['Pn 2 lis', '08:00', '17:30', '0:30', '9:00', 'Zatwierdzony · +1 h'],
    ])
    expect(view.rows.filter((r) => r.isToday).map((r) => r.date)).toEqual(['2026-11-12'])

    expect(view.week.normMinutes).toBe(1920)
    expect(view.week.days.map((d) => [d.label, d.minutes, d.note ?? null, d.isToday])).toEqual([
      ['Pn', 480, null, false],
      ['Wt', 450, null, false],
      ['Śr', null, 'Święto', false],
      ['Cz', 360, null, true],
      ['Pt', null, null, false],
    ])

    expect(view.monthSummary).toMatchObject({
      workedLabel: '62 h 30 min',
      normLabel: '160 h',
      progressPercent: 39.1,
    })
    expect(view.monthSummary.stats.map(({ label, value }) => [label, value])).toEqual([
      ['Wymiar miesiąca', '160 h'],
      ['Nadgodziny', '1 h'],
      ['Pozostało do wymiaru', '97 h 30 min'],
    ])
  })

  it('dzień w toku: czas pracy = asOf − wejście − przerwa (14:30 − 08:00 − 0:30 = 6:00)', () => {
    const { asOf, timesheet } = data()
    const today = timesheet.find((entry) => entry.date === asOf.slice(0, 10))
    expect(today?.kind).toBe('work')
    if (today?.kind !== 'work') return
    expect(today.clockOut).toBeNull()
    const elapsed = differenceInMinutes(parseISO(asOf), parseISO(`${today.date}T${today.clockIn}`))
    expect(today.workedMinutes).toBe(elapsed - today.breakMinutes)
  })
})

describe('Czas pracy ERP – formatowanie i przypadki brzegowe', () => {
  it('formatuje czas jak zegar i dzień ze skrótem', () => {
    expect(formatWorkTimeClock(0)).toBe('0:00')
    expect(formatWorkTimeClock(30)).toBe('0:30')
    expect(formatWorkTimeClock(450)).toBe('7:30')
    expect(formatWorkTimeClock(605)).toBe('10:05')
    expect(formatWorkTimeDay('2026-11-15')).toBe('Nd 15 lis')
  })

  it('KPI bez nadgodzin i z oczekującymi korektami', () => {
    const base = data()
    const custom: WorkTimeData = {
      ...base,
      summary: { ...base.summary, pendingCorrections: 2 },
      timesheet: base.timesheet.map((e) => (e.kind === 'work' ? { ...e, overtimeMinutes: 0 } : e)),
    }
    const kpis = getWorkTimeKpis(custom)
    expect(kpis[2]).toMatchObject({ value: '0 h', description: 'brak nadgodzin w tym miesiącu' })
    expect(kpis[3]).toMatchObject({ value: '2', description: '2 oczekujące' })
  })

  it('nadgodziny w kilku dniach – liczba dni', () => {
    const base = data()
    const custom: WorkTimeData = {
      ...base,
      timesheet: base.timesheet.map((e) => (e.kind === 'work' ? { ...e, overtimeMinutes: 30 } : e)),
    }
    expect(getWorkTimeKpis(custom)[2]).toMatchObject({
      value: '4 h',
      description: '8 dni · do odbioru lub wypłaty',
    })
  })

  it('pasek postępu i „pozostało” nie wychodzą poza zakres', () => {
    const base = data()
    const over = getWorkTimeMonthSummary({
      ...base,
      summary: { ...base.summary, workedMinutes: 10_000 },
    })
    expect(over.progressPercent).toBe(100)
    expect(over.stats.at(-1)?.value).toBe('0 h')
    const empty = getWorkTimeMonthSummary({ ...base, summary: { ...base.summary, normMinutes: 0 } })
    expect(empty.progressPercent).toBe(0)
  })

  it('odrzuca niepoprawne dane', () => {
    const work = rawWorkTime.timesheet[0]!
    expect(workTimeEntrySchema.safeParse({ ...work, clockIn: '8:00' }).success).toBe(false)
    expect(workTimeEntrySchema.safeParse({ ...work, clockOut: '24:00' }).success).toBe(false)
    expect(workTimeEntrySchema.safeParse({ ...work, breakMinutes: -5 }).success).toBe(false)
    expect(workTimeEntrySchema.safeParse({ ...work, status: 'done' }).success).toBe(false)
    expect(workTimeEntrySchema.safeParse({ kind: 'holiday', date: '2026-11-11' }).success).toBe(
      false,
    )
    expect(
      workTimeDataSchema.safeParse({
        ...rawWorkTime,
        timesheet: [rawWorkTime.timesheet[0], rawWorkTime.timesheet[0]],
      }).success,
    ).toBe(false)
    expect(workTimeDataSchema.safeParse({ ...rawWorkTime, month: '2026-13' }).success).toBe(false)
  })
})

describe('Czas pracy ERP – zestawienie CSV', () => {
  it('eksportuje ewidencję chronologicznie z nagłówkiem', () => {
    const lines = toWorkTimeCsv(data()).split('\r\n')
    expect(lines).toHaveLength(10)
    expect(lines[0]).toBe('Data;Wejście;Wyjście;Przerwa;Czas pracy;Status')
    expect(lines[1]).toBe('2026-11-02;08:00;17:30;0:30;9:00;Zatwierdzony · +1 h')
    expect(lines[8]).toBe('2026-11-11;;;;;Święto Niepodległości')
    expect(lines[9]).toBe('2026-11-12;08:00;w toku;0:30;6:00;W toku')
    expect(getWorkTimeCsvFileName('2026-11')).toBe('ewidencja-czasu-pracy-2026-11.csv')
  })

  it('neutralizuje formuły także po tabulatorze i CR (OWASP)', () => {
    expect(toCsvField('=1+1')).toBe("'=1+1")
    expect(toCsvField('+48 600')).toBe("'+48 600")
    expect(toCsvField('-5')).toBe("'-5")
    expect(toCsvField('@SUM(A1)')).toBe("'@SUM(A1)")
    expect(toCsvField('\tcmd')).toBe("'\tcmd")
    expect(toCsvField('\rcmd')).toBe(`"'\rcmd"`)
    expect(toCsvField('Zatwierdzony')).toBe('Zatwierdzony')
  })

  it('cytuje separatory i neutralizuje formuły', () => {
    const base = data()
    const csv = toWorkTimeCsv({
      ...base,
      timesheet: [
        { kind: 'holiday', date: '2026-11-11', name: 'Święto; "A"' },
        { kind: 'holiday', date: '2026-11-01', name: '=HYPERLINK("x")' },
      ],
    })
    const lines = csv.split('\r\n')
    expect(lines[1]).toBe(`2026-11-01;;;;;"'=HYPERLINK(""x"")"`)
    expect(lines[2]).toBe('2026-11-11;;;;;"Święto; ""A"""')
  })
})
