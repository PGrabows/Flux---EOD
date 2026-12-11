import { addDays, differenceInCalendarDays, format, isWeekend, parseISO } from 'date-fns'

/** Najdłuższy liczony zakres (dni kalendarzowe) – ochrona przed pętlą po absurdalnych datach. */
export const ERP_MAX_WORKDAY_RANGE_DAYS = 366

/**
 * Liczba dni roboczych w zakresie `from`–`to` (włącznie, daty `yyyy-MM-dd`): bez sobót,
 * niedziel i dni ustawowo wolnych (`holidays`, zakresy włącznie). Szacunek klienta (podgląd
 * w formularzu urlopu) – wiążącą liczbę dni wylicza serwer kadr (wymiar etatu, grafik).
 * Pusty/odwrócony zakres albo dłuższy niż `ERP_MAX_WORKDAY_RANGE_DAYS` → `null`.
 */
export function countErpWorkdays(
  from: string,
  to: string,
  holidays: readonly { from: string; to: string }[] = [],
): number | null {
  if (!from || !to) return null
  const start = parseISO(from)
  const end = parseISO(to)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null
  const span = differenceInCalendarDays(end, start)
  if (span < 0 || span >= ERP_MAX_WORKDAY_RANGE_DAYS) return null

  let count = 0
  for (let offset = 0; offset <= span; offset += 1) {
    const day = addDays(start, offset)
    if (isWeekend(day)) continue
    const iso = format(day, 'yyyy-MM-dd')
    if (holidays.some((holiday) => holiday.from <= iso && iso <= holiday.to)) continue
    count += 1
  }
  return count
}
