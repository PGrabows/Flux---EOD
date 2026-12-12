import { format, parseISO } from 'date-fns'
import { pl } from 'date-fns/locale'

import { formatPlAmount, pluralizePl } from '@/lib/format'

/** „6 etapów”, „4 etapy”, „1 etap”. */
export function formatStepCount(count: number): string {
  return `${count} ${pluralizePl(count, ['etap', 'etapy', 'etapów'])}`
}

/** Opis pozycji listy procesów: „6 etapów · 14 w obiegu”, „… · 1 200 w obiegu” (NBSP). */
export function formatProcessMeta(stepCount: number, activeDocuments: number): string {
  return `${formatStepCount(stepCount)} · ${formatPlAmount(activeDocuments)} w obiegu`
}

/** Termin etapu: „do 2 dni”, „do 1 dnia”; bez terminu – „—”. */
export function formatStepSla(days: number | null): string {
  if (days === null) return '—'
  return `do ${days} ${days === 1 ? 'dnia' : 'dni'}`
}

/** Data zmiany procesu: „2 paź 2026”. */
export function formatProcessDate(iso: string): string {
  return format(parseISO(iso), 'd MMM yyyy', { locale: pl })
}
