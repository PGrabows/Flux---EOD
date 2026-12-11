/** Fragment kontekstu sprawdzenia Zod (`refine(..., { when })`) – lista dotychczasowych błędów. */
interface ErpRefinePayload {
  issues: readonly { path?: readonly PropertyKey[] }[]
}

/**
 * Warunek `when` reguły obiektu (`.refine(fn, { when })`): reguła działa mimo błędów innych
 * pól (wszystkie błędy naraz przy wysyłce), ale pomija się, gdy któreś z pól `fields` ma już
 * błąd (np. pusta lub niepoprawna data).
 */
export function erpUnlessIssuesIn(...fields: readonly string[]) {
  return (payload: ErpRefinePayload) =>
    !payload.issues.some((issue) => fields.includes(String(issue.path?.[0] ?? '')))
}
