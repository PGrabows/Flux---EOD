import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'

import { CSRF_HEADER, http, setCsrfToken } from '@/api/http'

/** Wysyła żądanie przez klienta (z interceptorami) i zwraca konfigurację, która „poszła”. */
async function send(method: string): Promise<InternalAxiosRequestConfig> {
  let sent: InternalAxiosRequestConfig | undefined
  const adapter: AxiosAdapter = async (config) => {
    sent = config
    return { data: null, status: 200, statusText: 'OK', headers: {}, config }
  }
  await http.request({ url: '/test', method, adapter })
  return sent!
}

afterEach(() => {
  setCsrfToken(null)
})

describe('http – nagłówek CSRF', () => {
  it.each(['post', 'put', 'patch', 'delete', 'POST'])(
    'dokleja X-CSRF-Token do %s',
    async (method) => {
      setCsrfToken('csrf-123')
      const config = await send(method)
      expect(config.headers.get(CSRF_HEADER)).toBe('csrf-123')
    },
  )

  it.each(['get', 'head', 'options'])('nie dokleja tokenu do %s', async (method) => {
    setCsrfToken('csrf-123')
    const config = await send(method)
    expect(config.headers.has(CSRF_HEADER)).toBe(false)
  })

  it('bez sesji (brak tokenu) nie wysyła nagłówka', async () => {
    const config = await send('post')
    expect(config.headers.has(CSRF_HEADER)).toBe(false)
  })

  it('po wyczyszczeniu tokenu przestaje go wysyłać', async () => {
    setCsrfToken('csrf-123')
    setCsrfToken(null)
    const config = await send('delete')
    expect(config.headers.has(CSRF_HEADER)).toBe(false)
  })

  it('wysyła ciasteczka sesji (withCredentials)', async () => {
    const config = await send('get')
    expect(config.withCredentials).toBe(true)
  })
})
