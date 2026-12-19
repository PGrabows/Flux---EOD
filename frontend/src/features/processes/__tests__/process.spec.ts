import { describe, expect, it } from 'vitest'

import { resolveSelectedProcessId } from '../utils/process'

describe('processes/process', () => {
  it('wybiera proces z parametru albo pierwszy z listy', () => {
    const ids = ['a', 'b']
    expect(resolveSelectedProcessId(ids, 'b')).toBe('b')
    expect(resolveSelectedProcessId(ids, 'x')).toBe('a')
    expect(resolveSelectedProcessId(ids, undefined)).toBe('a')
    expect(resolveSelectedProcessId(ids, ['b'])).toBe('a')
    expect(resolveSelectedProcessId([], 'b')).toBeUndefined()
  })
})
