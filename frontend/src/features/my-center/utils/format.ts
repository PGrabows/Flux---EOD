import {
  differenceInCalendarDays,
  differenceInMinutes,
  format,
  isSameDay,
  parseISO,
} from 'date-fns'
import { pl } from 'date-fns/locale'

import { formatPlAmount, NBSP, pluralizePl } from '@/lib/format'

import { URGENT_DAYS } from '../constants'
import type { AttentionItem, AttentionTimeTone, AttentionTiming } from '../types'

const DAY_FORMS = ['dzień', 'dni', 'dni'] as const

function days(count: number): string {
  return `${count} ${pluralizePl(count, DAY_FORMS)}`
}

/** „DOC-2026-00191 · Cloudly Sp. z o.o. · 4 000,00 PLN” (kwota opcjonalna). */
export function formatAttentionMeta(
  item: Pick<AttentionItem, 'documentNumber' | 'party' | 'amount' | 'currency'>,
): string {
  const parts = [item.documentNumber, item.party]
  if (item.amount !== undefined) {
    parts.push(`${formatPlAmount(item.amount, { fixedFraction: true })}${NBSP}${item.currency}`)
  }
  return parts.join(' · ')
}

/** Liczba dni kalendarzowych do terminu (ujemna – po terminie). */
export function getDaysUntilDue(dueIso: string, asOf: Date): number {
  return differenceInCalendarDays(parseISO(dueIso), asOf)
}

/** „Dziś”, „Jutro”, „za 2 dni”; po terminie – „1 dzień po terminie”. */
export function formatDueLabel(daysUntil: number): string {
  if (daysUntil < 0) return `${days(-daysUntil)} po terminie`
  if (daysUntil === 0) return 'Dziś'
  if (daysUntil === 1) return 'Jutro'
  return `za ${days(daysUntil)}`
}

/** „przed chwilą”, „15 min temu”, „2 godz. temu”, „wczoraj”, „3 dni temu”. */
export function formatReceivedLabel(atIso: string, asOf: Date): string {
  const at = parseISO(atIso)
  if (isSameDay(at, asOf)) {
    const minutes = Math.max(0, differenceInMinutes(asOf, at))
    if (minutes < 1) return 'przed chwilą'
    if (minutes < 60) return `${minutes} min temu`
    return `${Math.floor(minutes / 60)} godz. temu`
  }
  const daysAgo = differenceInCalendarDays(asOf, at)
  if (daysAgo === 1) return 'wczoraj'
  if (daysAgo < 1) return 'przed chwilą'
  return `${days(daysAgo)} temu`
}

/** „od dziś”, „od wczoraj”, „od 2 dni”. */
export function formatWaitingLabel(sinceIso: string, asOf: Date): string {
  const daysWaiting = differenceInCalendarDays(asOf, parseISO(sinceIso))
  if (daysWaiting <= 0) return 'od dziś'
  if (daysWaiting === 1) return 'od wczoraj'
  return `od ${days(daysWaiting)}`
}

/** „20 lis”. */
export function formatShortDate(iso: string): string {
  return format(parseISO(iso), 'd MMM', { locale: pl })
}

export interface AttentionTimeInfo {
  label: string
  tone: AttentionTimeTone
  /** Wartość atrybutu `datetime` elementu `<time>`. */
  value: string
  urgent: boolean
}

/** Etykieta kolumny „Kiedy”, jej ton oraz pilność sprawy – względem chwili `asOf`. */
export function getAttentionTimeInfo(timing: AttentionTiming, asOf: Date): AttentionTimeInfo {
  switch (timing.kind) {
    case 'due': {
      const daysUntil = getDaysUntilDue(timing.date, asOf)
      const urgent = daysUntil <= URGENT_DAYS
      return {
        label: formatDueLabel(daysUntil),
        tone: daysUntil <= 0 ? 'danger' : urgent ? 'warning' : 'muted',
        value: timing.date,
        urgent,
      }
    }
    case 'received':
      return {
        label: formatReceivedLabel(timing.at, asOf),
        tone: 'muted',
        value: timing.at,
        urgent: false,
      }
    case 'waiting':
      return {
        label: formatWaitingLabel(timing.since, asOf),
        tone: 'muted',
        value: timing.since,
        urgent: false,
      }
    case 'date':
      return {
        label: formatShortDate(timing.date),
        tone: 'muted',
        value: timing.date,
        urgent: false,
      }
  }
}
