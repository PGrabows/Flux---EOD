import type { RouteLocationRaw } from 'vue-router'

import type { AppRouteName } from '@/router/types'

import type {
  ErpAbsenceType,
  ErpContactStatus,
  ErpRequestCategory,
  ErpRequestStatus,
  ErpWorkTimeStatus,
} from './schemas'
import type {
  ErpRequestFormType,
  ErpRequestFormTypeWithVariant,
  ErpRequestFormVariantOf,
} from './request-form-types'
import type { ErpTone } from './types'

/*
 * Kolory statusów wynikają z enuma statusu domeny (mapy `Record<Status, ErpTone>`), nigdy
 * z polskiej etykiety – zmiana tekstu nie może zmienić koloru.
 */

/* ── Wnioski ── */

/** Etykiety statusów wniosków i nieobecności (Figma). */
export const ERP_REQUEST_STATUS_LABELS: Record<ErpRequestStatus, string> = {
  draft: 'Wersja robocza',
  'awaiting-approval': 'Do akceptacji',
  'in-progress': 'W realizacji',
  approved: 'Zaakceptowany',
  rejected: 'Odrzucony',
}

/** Kolor plakietki statusu wniosku (Figma). */
export const ERP_REQUEST_STATUS_TONES: Record<ErpRequestStatus, ErpTone> = {
  draft: 'neutral',
  'awaiting-approval': 'amber',
  'in-progress': 'amber',
  approved: 'green',
  rejected: 'red',
}

/**
 * Wnioski „w toku” – jedna reguła dla KPI Pulpitu („Wnioski w toku”, opis „1 do akceptacji ·
 * 1 wersja robocza”) i licznika przy zakładce „Wnioski”: wnioski czekające na decyzję
 * („Do akceptacji”) albo na działanie pracownika („Wersja robocza”). „W realizacji” to wnioski
 * już przyjęte do obsługi – nie wymagają niczego od pracownika, więc się nie liczą.
 */
export const ERP_PENDING_REQUEST_STATUSES = [
  'awaiting-approval',
  'draft',
] as const satisfies readonly ErpRequestStatus[]

/** Etykiety kategorii wniosków (szary chip w liście wniosków). */
export const ERP_REQUEST_CATEGORY_LABELS: Record<ErpRequestCategory, string> = {
  leave: 'Urlop',
  'personal-data': 'Dane osobowe',
  hr: 'Kadry',
  bhp: 'BHP',
  ideabox: 'IdeaBox',
}

/**
 * Kolor kafelka ikony wniosku wg kategorii – tylko Pulpit („Ostatnie wnioski”, Figma: różne
 * kolory). Lista w zakładce „Wnioski” ma w Figmie wszystkie kafelki niebieskie – celowo nie
 * używa tej mapy.
 */
export const ERP_REQUEST_CATEGORY_TONES: Record<ErpRequestCategory, ErpTone> = {
  leave: 'blue',
  'personal-data': 'violet',
  hr: 'blue',
  bhp: 'amber',
  ideabox: 'blue',
}

/** Lista wniosków (zakładka „Wnioski”) – m.in. okruszek katalogu „Nowy wniosek”. */
export const ERP_REQUESTS_ROUTE = {
  name: 'erp-requests',
} as const satisfies { name: AppRouteName }

/** Katalog rodzajów wniosków („Nowy wniosek” na Pulpicie i w zakładce „Wnioski”). */
export const ERP_REQUEST_CATALOG_ROUTE = {
  name: 'erp-request-new',
} as const satisfies { name: AppRouteName }

/**
 * Cel przycisków akcji kontekstowych („Wniosek urlopowy”, „Zgłoś korektę”, „Zmień dane”…) –
 * formularz wniosku danego rodzaju. `variant` (`?variant=`) tylko dla rodzajów z wariantami,
 * np. `erpRequestFormRoute('certificate', { variant: 'salary' })`.
 */
export function erpRequestFormRoute<T extends ErpRequestFormType>(
  type: T,
  ...[options]: T extends ErpRequestFormTypeWithVariant
    ? [options?: { variant?: ErpRequestFormVariantOf<T> }]
    : []
): RouteLocationRaw {
  const variant = options?.variant
  return {
    name: 'erp-request-form',
    params: { type },
    ...(variant ? { query: { variant } } : {}),
  }
}

/* ── Nieobecności ── */

export const ERP_ABSENCE_TYPE_LABELS: Record<ErpAbsenceType, string> = {
  annual: 'Urlop wypoczynkowy',
  'on-demand': 'Urlop na żądanie',
  occasional: 'Urlop okolicznościowy',
  childcare: 'Opieka nad dzieckiem',
  unpaid: 'Urlop bezpłatny',
  sick: 'Zwolnienie lekarskie',
}

/** Kolor plakietki statusu nieobecności – jak status wniosku, z którego wynika. */
export const ERP_ABSENCE_STATUS_TONES: Record<ErpRequestStatus, ErpTone> = ERP_REQUEST_STATUS_TONES

/**
 * Kolor kafelka nieobecności (zakładka „Nieobecności”, Figma): w toku – bursztynowy (jak na
 * kalendarzu), zaakceptowana – niebieski, odrzucona – czerwony, wersja robocza – szary.
 * Pulpit („Nadchodzące nieobecności”) ma w Figmie zawsze niebieski kafelek – patrz
 * `dashboard/utils.ts`.
 */
export const ERP_ABSENCE_TILE_TONES: Record<ErpRequestStatus, ErpTone> = {
  draft: 'neutral',
  'awaiting-approval': 'amber',
  'in-progress': 'amber',
  approved: 'blue',
  rejected: 'red',
}

/* ── Czas pracy ── */

/** Kolor plakietki statusu dnia ewidencji (Figma: „W toku” bursztyn, „Zatwierdzony” zieleń). */
export const ERP_WORK_TIME_STATUS_TONES: Record<ErpWorkTimeStatus, ErpTone> = {
  'in-progress': 'amber',
  'awaiting-approval': 'amber',
  approved: 'green',
  rejected: 'red',
}

/* ── Moje dane ── */

/** Kolor plakietki kontaktu awaryjnego: „Aktualny” – zieleń, „Do aktualizacji” – bursztyn. */
export const ERP_CONTACT_STATUS_TONES: Record<ErpContactStatus, ErpTone> = {
  current: 'green',
  outdated: 'amber',
}
