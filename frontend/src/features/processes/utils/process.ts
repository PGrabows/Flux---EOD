/** Proces z `?process=` albo pierwszy z listy (domyślny). */
export function resolveSelectedProcessId(
  ids: readonly string[],
  requested: unknown,
): string | undefined {
  return typeof requested === 'string' && ids.includes(requested) ? requested : ids[0]
}
