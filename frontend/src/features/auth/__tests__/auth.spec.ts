import { AxiosError } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { http } from '@/api/http'
import { fetchCurrentSession, login, toLoginError } from '@/features/auth/api/auth'
import { createMockSession } from '@/features/auth/mocks/session'
import { apiError } from '@/test/http'

const payload = { username: 'jan.kowalski', password: 'tajne-haslo' }

afterEach(() => {
  vi.restoreAllMocks()
})

describe('toLoginError', () => {
  it('401 invalid_credentials → błędne dane', () => {
    expect(toLoginError(apiError(401, 'invalid_credentials'))).toEqual({
      kind: 'invalid-credentials',
    })
  })

  it.each([
    [423, 'account_temporarily_locked'],
    [429, 'too_many_requests'],
  ])('%i %s → chwilowa blokada z Retry-After', (status, code) => {
    expect(toLoginError(apiError(status, code, { 'retry-after': '300' }))).toEqual({
      kind: 'temporarily-locked',
      retryAfterSeconds: 300,
    })
  })

  it.each([undefined, 'abc', '0', '-5'])('ignoruje niepoprawny Retry-After (%s)', (value) => {
    const headers: Record<string, string> = value === undefined ? {} : { 'retry-after': value }
    expect(toLoginError(apiError(429, 'too_many_requests', headers))).toEqual({
      kind: 'temporarily-locked',
      retryAfterSeconds: undefined,
    })
  })

  it.each([
    ['bez kodu (JSON z innym kształtem)', apiError(429, undefined, { 'retry-after': '60' }), 60],
    ['bez Retry-After', apiError(429), undefined],
  ])('429 %s (np. nginx limit_req) → chwilowa blokada', (_label, error, seconds) => {
    expect(toLoginError(error)).toEqual({ kind: 'temporarily-locked', retryAfterSeconds: seconds })
  })

  it('429 z odpowiedzią HTML → chwilowa blokada z Retry-After', () => {
    const error = apiError(429, undefined, { 'retry-after': '60' })
    error.response!.data = '<html><body>429 Too Many Requests</body></html>'
    expect(toLoginError(error)).toEqual({ kind: 'temporarily-locked', retryAfterSeconds: 60 })
  })

  it('403 csrf_failed → żądanie odrzucone', () => {
    expect(toLoginError(apiError(403, 'csrf_failed'))).toEqual({ kind: 'request-rejected' })
  })

  it('422 → niepoprawne dane', () => {
    expect(toLoginError(apiError(422, 'validation_error'))).toEqual({ kind: 'invalid-request' })
  })

  it('423 account_locked → trwała blokada bez odliczania', () => {
    expect(toLoginError(apiError(423, 'account_locked', { 'retry-after': '300' }))).toEqual({
      kind: 'account-locked',
    })
  })

  it('403 account_inactive → konto nieaktywne', () => {
    expect(toLoginError(apiError(403, 'account_inactive'))).toEqual({ kind: 'account-inactive' })
  })

  it.each([
    ['401 bez kodu', apiError(401)],
    ['403 bez kodu', apiError(403)],
    ['423 bez kodu', apiError(423)],
    ['500', apiError(500)],
    ['niepasujący status i kod', apiError(401, 'account_locked')],
    ['brak odpowiedzi (sieć)', new AxiosError('Network Error')],
    ['nie-Axios', new Error('boom')],
  ])('%s → unknown', (_label, error) => {
    expect(toLoginError(error)).toEqual({ kind: 'unknown' })
  })
})

describe('login', () => {
  it('wysyła login i hasło (bez remember) i zwraca sesję', async () => {
    const session = createMockSession()
    const post = vi.spyOn(http, 'post').mockResolvedValueOnce({ data: session })

    await expect(login(payload)).resolves.toEqual(session)
    expect(post).toHaveBeenCalledWith('/auth/login', payload)
  })

  it('odrzuca odpowiedź w starym formacie (token w body)', async () => {
    vi.spyOn(http, 'post').mockResolvedValueOnce({ data: { token: 'x' } })
    await expect(login(payload)).rejects.toThrow()
  })

  it('w buildzie demo loguje przykładowego użytkownika bez żądania HTTP i bez storage', async () => {
    vi.stubEnv('VITE_DEMO_MODE', 'true')
    const post = vi.spyOn(http, 'post')
    const setItem = vi.spyOn(Storage.prototype, 'setItem')

    const session = await login(payload)

    expect(session.user.roles).toEqual(['SysAdmin'])
    expect(post).not.toHaveBeenCalled()
    expect(setItem).not.toHaveBeenCalled()
  })
})

describe('fetchCurrentSession', () => {
  it('pobiera GET /auth/me', async () => {
    const session = createMockSession()
    const get = vi.spyOn(http, 'get').mockResolvedValueOnce({ data: session })

    await expect(fetchCurrentSession()).resolves.toEqual(session)
    expect(get).toHaveBeenCalledWith('/auth/me')
  })
})
