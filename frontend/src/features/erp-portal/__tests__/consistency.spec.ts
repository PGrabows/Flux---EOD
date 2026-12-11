import { describe, expect, it } from 'vitest'

import { fetchErpAbsences } from '../absences/api'
import { useErpNavCounters } from '../composables/useErpNavCounters'
import { fetchErpDashboard } from '../dashboard/api'
import { selectRecentRequests } from '../dashboard/utils'
import { fetchErpPayroll } from '../payroll/api'
import { getLastPayslip, getYearPayouts } from '../payroll/utils'
import { fetchErpProfile } from '../profile/api'
import rawEmployee from '../mocks/employee.json'
import rawProfile from '../profile/mocks/profile.json'
import { fetchErpRequestCatalog } from '../request-catalog/api'
import { fetchBhpAlertFormContext } from '../request-forms/bhp-alert/api'
import { fetchIdeaBoxFormContext } from '../request-forms/ideabox/api'
import { fetchLeaveFormContext } from '../request-forms/leave/api'
import { fetchPersonalDataFormContext } from '../request-forms/personal-data/api'
import { fetchErpRequests } from '../requests/api'
import { countErpPendingRequests } from '../utils/status'
import { sortTimesheet } from '../work-time/utils'
import { fetchErpWorkTime } from '../work-time/api'

/*
 * Test krzyżowy danych demo: Pulpit, Wnioski, Nieobecności, Czas pracy, Wynagrodzenia
 * i Moje dane opisują tego samego pracownika w tej samej chwili (`asOf`) – liczby na
 * różnych zakładkach muszą się zgadzać.
 */
async function loadAll() {
  const [dashboard, requests, absences, workTime, payroll, profile] = await Promise.all([
    fetchErpDashboard(),
    fetchErpRequests(),
    fetchErpAbsences(),
    fetchErpWorkTime(),
    fetchErpPayroll(),
    fetchErpProfile(),
  ])
  return { dashboard, requests, absences, workTime, payroll, profile }
}

describe('Portal ERP – spójność danych demo', () => {
  it('wszystkie zakładki mają tę samą chwilę serwera (asOf)', async () => {
    const all = await loadAll()
    const asOfs = new Set(Object.values(all).map((data) => data.asOf))
    expect([...asOfs]).toEqual(['2026-11-12T14:30:00'])
  })

  it('wnioski urlopowe (zaakceptowane i w toku) = nieobecności (okres, dni, status)', async () => {
    const { requests, absences } = await loadAll()
    const key = (item: { from: string; to: string; workdays: number; status: string }) =>
      `${item.from}/${item.to}/${item.workdays}/${item.status}`
    const fromRequests = requests.requests
      .filter((r) => r.category === 'leave' && r.status !== 'draft' && r.status !== 'rejected')
      .map((r) => {
        if (r.subject.kind !== 'period') throw new Error(`Wniosek ${r.number} bez okresu`)
        return key({ ...r.subject, status: r.status })
      })
    expect(fromRequests.sort()).toEqual(absences.absences.map(key).sort())
  })

  it('saldo urlopu: Σ dni wypoczynkowego (z „na żądanie”) = 12, dostępne 14 z 26', async () => {
    const { absences, dashboard, profile } = await loadAll()
    const { leave } = absences
    const used = absences.absences.filter(
      (a) =>
        a.status === 'approved' &&
        (a.type === 'annual' || a.type === 'on-demand') &&
        a.from.startsWith(`${leave.year}-`),
    )
    expect(used.reduce((sum, a) => sum + a.workdays, 0)).toBe(leave.usedDays)
    expect(leave.usedDays).toBe(12)
    expect(leave.entitlementDays - leave.usedDays).toBe(leave.availableDays)
    expect(leave.availableDays).toBe(14)
    expect(used.filter((a) => a.type === 'on-demand')).toHaveLength(leave.onDemand.usedDays)
    expect(leave.onDemand.usedDays).toBe(1)

    expect(dashboard.leave).toEqual({
      year: leave.year,
      entitlementDays: leave.entitlementDays,
      availableDays: leave.availableDays,
      usedDays: leave.usedDays,
    })
    expect(profile.employment.annualLeaveDays).toBe(leave.entitlementDays)
  })

  it('formularz urlopu: saldo = Nieobecności, akceptujący = przełożony z „Moich danych”', async () => {
    const [{ absences, profile }, leaveForm] = await Promise.all([
      loadAll(),
      fetchLeaveFormContext(),
    ])
    expect(leaveForm.asOf).toBe(absences.asOf)
    expect(leaveForm.balance).toEqual({
      year: absences.leave.year,
      availableDays: absences.leave.availableDays,
    })
    expect(leaveForm.holidays).toEqual(absences.holidays)
    expect(leaveForm.approver.label).toBe(profile.employment.supervisorName)
    expect(leaveForm.approver.department).toBe(profile.employment.department)
    expect(leaveForm.approvalSteps[0]?.actor).toBe(profile.employment.supervisorName)
  })

  it('nadchodzący urlop na Pulpicie = zaplanowana nieobecność', async () => {
    const { dashboard, absences } = await loadAll()
    const asOfDay = dashboard.asOf.slice(0, 10)
    const upcoming = dashboard.upcomingAbsences.filter((a) => a.kind === 'leave')
    const planned = absences.absences.filter((a) => a.to >= asOfDay && a.status !== 'rejected')
    expect(
      upcoming.map(({ type, from, to, workdays, status }) => ({
        type,
        from,
        to,
        workdays,
        status,
      })),
    ).toEqual(
      planned.map(({ type, from, to, workdays, status }) => ({ type, from, to, workdays, status })),
    )
  })

  it('„Wnioski w toku”: lista wniosków = KPI Pulpitu = licznik zakładki', async () => {
    const { requests, dashboard } = await loadAll()
    const pending = countErpPendingRequests(requests.requests.map((r) => r.status))
    expect(pending).toEqual({ awaitingApproval: 1, drafts: 1, total: 2 })
    expect(dashboard.requestsInProgress).toEqual({
      awaitingApproval: pending.awaitingApproval,
      drafts: pending.drafts,
    })
    expect(useErpNavCounters().counters.value.requests).toBe(pending.total)
  })

  it('„Ostatnie wnioski” = 3 najnowsze z listy z pominięciem wersji roboczych', async () => {
    const { requests, dashboard } = await loadAll()
    const fromList = selectRecentRequests(
      requests.requests.map((r) => ({
        id: r.id,
        number: r.number,
        title: r.title,
        category: r.category,
        status: r.status,
        updatedOn: r.updatedAt.slice(0, 10),
      })),
    )
    expect(selectRecentRequests(dashboard.recentRequests)).toEqual(fromList)
  })

  it('ostatnia wypłata na Pulpicie = najnowszy wypłacony pasek', async () => {
    const { dashboard, payroll } = await loadAll()
    const last = getLastPayslip(payroll)!
    expect(dashboard.lastPayout).toEqual({
      period: last.period,
      paidOn: last.paidOn,
      netMinor: last.netMinor,
      currency: payroll.currency,
    })
    expect(getYearPayouts(payroll)).toMatchObject({ count: 10, netMinor: 6_120_000 })
  })

  it('czas pracy: Pulpit = rozliczenie „Czasu pracy”, tydzień = ewidencja', async () => {
    const { dashboard, workTime } = await loadAll()
    expect(dashboard.workTime).toEqual({
      month: workTime.month,
      workedMinutes: workTime.summary.workedMinutes,
      normToDateMinutes: workTime.summary.normToDateMinutes,
    })
    expect(dashboard.workWeek).toEqual(workTime.workWeek)

    const timesheet = new Map(sortTimesheet(workTime.timesheet).map((e) => [e.date, e]))
    for (const day of workTime.workWeek.days) {
      const entry = timesheet.get(day.date)
      if (!entry) {
        expect(day.workedMinutes).toBeNull()
      } else if (entry.kind === 'holiday') {
        expect(day.holiday).toBe(entry.name)
      } else {
        expect(day.workedMinutes).toBe(entry.workedMinutes)
      }
    }
    const monthWorked = workTime.timesheet.reduce(
      (sum, e) => sum + (e.kind === 'work' ? e.workedMinutes : 0),
      0,
    )
    expect(monthWorked).toBe(workTime.summary.workedMinutes)
  })
  it('pracownik formularzy (autor, zgłaszający) = „Moje dane”; formularze z tą samą chwilą', async () => {
    const [profile, ideaBox, bhp, personalData, leave] = await Promise.all([
      fetchErpProfile(),
      fetchIdeaBoxFormContext(),
      fetchBhpAlertFormContext(),
      fetchPersonalDataFormContext(),
      fetchLeaveFormContext(),
    ])
    expect(rawEmployee.name).toBe(profile.personal.fullName)
    expect(profile.employment.employeeNumber).toBe(`P-${rawEmployee.id.slice(-5)}`)
    expect(ideaBox.author).toEqual(rawEmployee)
    expect(bhp.reporter).toEqual(rawEmployee)
    expect(personalData.current.lastName).toBe(rawEmployee.name.split(' ').at(-1))
    for (const form of [ideaBox, bhp, personalData, leave]) expect(form.asOf).toBe(profile.asOf)
  })

  it('formularz zmiany danych: obecne dane = „Moje dane”, czas obsługi = katalog', async () => {
    const [context, catalog] = await Promise.all([
      fetchPersonalDataFormContext(),
      fetchErpRequestCatalog(),
    ])
    const personal = rawProfile.personal
    expect(context.current.residentialAddress).toEqual(personal.residentialAddress)
    expect(context.current.correspondenceAddress).toEqual(personal.correspondenceAddress)
    expect(context.current.phone).toBe(personal.phone)
    expect(context.current.email).toBe(personal.email)
    expect(context.current.bankAccount).toBe(personal.bankAccount)
    expect(personal.fullName.endsWith(` ${context.current.lastName}`)).toBe(true)

    // Czas obsługi w katalogu „Nowy wniosek” (dział kadr, 3 dni) = krok obiegu formularza.
    const entry = catalog.items.find((item) => item.type === 'personal-data')
    expect(entry?.process).toMatchObject({ actor: 'hr', sla: { kind: 'days', days: 3 } })
    expect(context.approvalSteps.at(-1)?.description).toBe('ok. 3 dni')
  })

  it('formularz IdeaBox: ostatni krok oceny = komisja z katalogu (cykl miesięczny)', async () => {
    const [context, catalog] = await Promise.all([
      fetchIdeaBoxFormContext(),
      fetchErpRequestCatalog(),
    ])
    const process = catalog.items.find((item) => item.type === 'ideabox')?.process
    expect(process).toMatchObject({
      kind: 'review',
      actor: 'ideabox-committee',
      sla: { kind: 'monthly-cycle' },
    })
    expect(context.evaluationSteps.at(-1)).toMatchObject({
      actor: 'Komisja IdeaBox',
      description: 'posiedzenie raz w miesiącu',
    })
  })

  it('formularz Alert BHP: osoby jak zastępcy w urlopie, obszar ostatniego alertu w słowniku', async () => {
    const [context, leave, requests] = await Promise.all([
      fetchBhpAlertFormContext(),
      fetchLeaveFormContext(),
      fetchErpRequests(),
    ])
    for (const person of leave.substitutes) {
      expect(context.people).toContainEqual({ id: person.id, label: person.label })
    }
    // Ostatni alert w Wnioskach (BHP-2026-00057) – obszar „Hala B” istnieje w słowniku.
    const lastBhp = requests.requests.find((item) => item.number === 'BHP-2026-00057')
    expect(lastBhp?.subject.kind === 'text' && lastBhp.subject.title).toBe('Hala B')
    expect(context.areas.map((area) => area.label)).toContain('Hala B')
  })
})
