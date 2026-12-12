import { describe, expect, it } from 'vitest'

import { fetchErpProfile } from '../api'
import { profileDataSchema } from '../schemas'
import type { ProfileData } from '../types'
import { formatProfileAge, toFamilyMemberEntry, toProfileViewModel } from '../utils'

const pairs = (fields: { label: string; value: string }[]) =>
  fields.map(({ label, value }) => [label, value])

describe('Moje dane ERP – dane demo', () => {
  it('model widoku odpowiada Figmie', async () => {
    const view = toProfileViewModel(await fetchErpProfile())

    expect(pairs(view.personal)).toEqual([
      ['Imię i nazwisko', 'Jan Kowalski'],
      ['Data urodzenia', '14 mar 1988'],
      ['PESEL', '880314•••••'],
      ['Adres zamieszkania', 'ul. Leśna 12/4, 30-001 Kraków'],
      ['Adres e-mail', 'jan.kowalski@fluxis.pl'],
      ['Telefon', '+48 600 123 456'],
      ['Rachunek bankowy', 'PL61 1090 •••• •••• •••• 1234'],
      ['Adres do korespondencji', 'taki sam jak zamieszkania'],
      ['Stan cywilny', 'żonaty'],
    ])
    expect(pairs(view.employment)).toEqual([
      ['Stanowisko', 'Specjalista ds. rozliczeń'],
      ['Dział', 'Finanse'],
      ['Przełożony', 'Anna Kowalska'],
      ['Data zatrudnienia', '1 cze 2019'],
      ['Rodzaj umowy', 'Umowa o pracę, czas nieokreślony'],
      ['Wymiar etatu', '1/1 etatu'],
      ['Numer pracownika', 'P-00482'],
      ['Lokalizacja', 'Kraków, ul. Długa 5'],
      ['Dni urlopu rocznie', '26 dni'],
    ])
    expect(view.emergencyContact).toMatchObject({
      title: 'Ewa Kowalska',
      meta: 'małżonek · +48 601 222 333',
      tone: 'red',
      status: 'Aktualny',
      statusTone: 'green',
    })
    expect(view.familyMembers.map(({ title, meta, tone }) => [title, meta, tone])).toEqual([
      ['Ewa Kowalska', 'małżonek · w ubezpieczeniu', 'violet'],
      ['Zuzanna Kowalska', 'dziecko · 8 lat · w ubezpieczeniu', 'violet'],
    ])
  })

  it('adres do korespondencji, brak przełożonego i brak kontaktu awaryjnego', async () => {
    const base = await fetchErpProfile()
    const data: ProfileData = {
      ...base,
      personal: {
        ...base.personal,
        correspondenceAddress: { street: 'ul. Polna 1', postalCode: '00-950', city: 'Warszawa' },
      },
      employment: { ...base.employment, supervisorName: null },
      emergencyContact: null,
    }
    const view = toProfileViewModel(data)
    expect(view.personal.find((f) => f.id === 'correspondence-address')?.value).toBe(
      'ul. Polna 1, 00-950 Warszawa',
    )
    expect(view.employment.find((f) => f.id === 'supervisor')?.value).toBe('—')
    expect(view.emergencyContact).toBeNull()
  })

  it('wiek i ubezpieczenie członka rodziny', () => {
    const asOf = new Date(2026, 10, 12)
    expect(
      toFamilyMemberEntry(
        {
          id: 'x',
          fullName: 'A B',
          relationship: 'child',
          birthDate: '2025-01-01',
          insured: false,
        },
        asOf,
      ).meta,
    ).toBe('dziecko · 1 rok')
    expect([1, 3, 5, 12, 22].map(formatProfileAge)).toEqual([
      '1 rok',
      '3 lata',
      '5 lat',
      '12 lat',
      '22 lata',
    ])
  })

  it('schemat odrzuca niezamaskowane dane wrażliwe i błędne wartości', async () => {
    const base = await fetchErpProfile()
    const withPersonal = (patch: Partial<ProfileData['personal']>) =>
      profileDataSchema.safeParse({ ...base, personal: { ...base.personal, ...patch } }).success

    expect(withPersonal({})).toBe(true)
    expect(withPersonal({ pesel: '88031412345' })).toBe(false)
    expect(withPersonal({ bankAccount: 'PL61 1090 1014 0000 0712 1981 1234' })).toBe(false)
    expect(withPersonal({ email: 'nie-email' })).toBe(false)
  })

  it('maska IBAN: zapis skrócony (Figma) i pełny PL IBAN; bez maski lub zła długość – błąd', async () => {
    const base = await fetchErpProfile()
    const accepts = (bankAccount: string) =>
      profileDataSchema.safeParse({ ...base, personal: { ...base.personal, bankAccount } }).success

    expect(accepts('PL61 1090 •••• •••• •••• 1234')).toBe(true)
    expect(accepts('PL61 1090 •••• •••• •••• •••• 1234')).toBe(true)
    expect(accepts('PL61 1090 •••• •••• 1234')).toBe(false)
    expect(accepts('PL61 1090 •••• •••• •••• •••• •••• 1234')).toBe(false)
    expect(accepts('PL61 1090 •••• 1014 •••• •••• 1234')).toBe(false)
  })

  it('„Do aktualizacji” – bursztynowa plakietka', async () => {
    const base = await fetchErpProfile()
    const view = toProfileViewModel({
      ...base,
      emergencyContact: { ...base.emergencyContact!, status: 'outdated' },
    })
    expect(view.emergencyContact).toMatchObject({ status: 'Do aktualizacji', statusTone: 'amber' })
  })

  it('schemat odrzuca błędne wartości kadrowe i relacje', async () => {
    const base = await fetchErpProfile()
    expect(
      profileDataSchema.safeParse({
        ...base,
        employment: { ...base.employment, fte: { numerator: 3, denominator: 2 } },
      }).success,
    ).toBe(false)
    expect(
      profileDataSchema.safeParse({
        ...base,
        familyMembers: [{ ...base.familyMembers[0], relationship: 'kuzyn' }],
      }).success,
    ).toBe(false)
  })
})
