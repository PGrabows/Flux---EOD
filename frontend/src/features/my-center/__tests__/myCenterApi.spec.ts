import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vitest'

import { fetchMyCenter, shouldRetryMyCenterQuery } from '../api/myCenter'
import { myCenterDataSchema } from '../schemas'

function axiosError(status?: number) {
  const config = { headers: new AxiosHeaders() }
  const response =
    status === undefined ? undefined : { status, statusText: '', headers: {}, config, data: null }
  return new AxiosError('fail', undefined, config, undefined, response)
}

describe('fetchMyCenter', () => {
  it('zwraca zwalidowane dane demo z domyślną walutą', async () => {
    const data = await fetchMyCenter()
    expect(data.items).toHaveLength(8)
    expect(data.items.every((item) => item.currency === 'PLN')).toBe(true)
  })
})

describe('myCenterDataSchema', () => {
  const base = {
    id: 'x',
    type: 'decree',
    title: 'Faktura',
    documentNumber: 'DOC-2026-00001',
    party: 'Firma',
    description: 'Opis',
    unread: false,
    timing: { kind: 'due', date: '2026-11-18' },
  }

  it('odrzuca nieznany typ, zły numer dokumentu i duplikaty', () => {
    const parse = (items: unknown[]) =>
      myCenterDataSchema.safeParse({ asOf: '2026-11-18T10:00:00', items }).success
    expect(parse([base])).toBe(true)
    expect(parse([{ ...base, type: 'unknown' }])).toBe(false)
    expect(parse([{ ...base, documentNumber: '../etc/passwd' }])).toBe(false)
    expect(parse([{ ...base, timing: { kind: 'due', date: 'jutro' } }])).toBe(false)
    expect(parse([base, base])).toBe(false)
  })
})

describe('shouldRetryMyCenterQuery', () => {
  it('ponawia tylko błędy sieci i 5xx, maksymalnie 3 razy', () => {
    expect(shouldRetryMyCenterQuery(0, axiosError())).toBe(true)
    expect(shouldRetryMyCenterQuery(0, axiosError(503))).toBe(true)
    expect(shouldRetryMyCenterQuery(3, axiosError(503))).toBe(false)
    expect(shouldRetryMyCenterQuery(0, axiosError(404))).toBe(false)
    expect(shouldRetryMyCenterQuery(0, new Error('zod'))).toBe(false)
  })
})
