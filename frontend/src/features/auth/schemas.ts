import { z } from 'zod'

/** Użytkownik w odpowiedzi `POST /api/auth/login` i `GET /api/auth/me`. */
export const authUserSchema = z.object({
  id: z.string(),
  username: z.string(),
  displayName: z.string(),
  email: z.string().nullish(),
  /** Kody ról z `docs/RBAC_Permissions_Matrix.md`, np. `SysAdmin`. */
  roles: z.array(z.string()),
})

/** Odpowiedź `POST /api/auth/login` i `GET /api/auth/me` (ten sam kształt). */
export const authSessionSchema = z.object({
  user: authUserSchema,
  /** Kody uprawnień (suma uprawnień ról) – po stronie klienta tylko do UX. */
  permissions: z.array(z.string()),
  /** Token CSRF sesji – trzymany wyłącznie w pamięci, wysyłany w `X-CSRF-Token`. */
  csrfToken: z.string(),
  /** ISO 8601 UTC. */
  sessionExpiresAt: z.string(),
})

export type AuthUser = z.infer<typeof authUserSchema>
export type AuthSession = z.infer<typeof authSessionSchema>
