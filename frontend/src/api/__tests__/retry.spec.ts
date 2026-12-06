import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vitest'

import { shouldRetryQuery } from '../retry'

function axiosError(status?: number) {
  const config = { headers: new AxiosHeaders() }
  const response =
    status === undefined ? undefined : { status, statusText: '', headers: {}, config, data: null }
  return new AxiosError('fail', undefined, config, undefined, response)
}

describe('shouldRetryQuery', () => {
  it('ponawia tylko błędy sieci i 5xx, maksymalnie 3 razy', () => {
    expect(shouldRetryQuery(0, axiosError())).toBe(true)
    expect(shouldRetryQuery(0, axiosError(503))).toBe(true)
    expect(shouldRetryQuery(2, axiosError(500))).toBe(true)
    expect(shouldRetryQuery(3, axiosError(503))).toBe(false)
    expect(shouldRetryQuery(0, axiosError(404))).toBe(false)
    expect(shouldRetryQuery(0, axiosError(409))).toBe(false)
    expect(shouldRetryQuery(0, new Error('zod'))).toBe(false)
  })
})
