import { describe, expect, it } from 'vitest'

import rawProcesses from '../mocks/processes.json'
import { processListSchema, processSchema } from '../schemas'

const base = rawProcesses.processes[0]!

describe('processes/schemas', () => {
  it('akceptuje dane demo', () => {
    const parsed = processListSchema.parse(rawProcesses)
    expect(parsed.processes).toHaveLength(5)
    expect(parsed.processes[0]!.steps[0]!.slaDays).toBeNull()
  })

  it('odrzuca zduplikowany identyfikator procesu', () => {
    const result = processListSchema.safeParse({ processes: [base, { ...base, name: 'Kopia' }] })
    expect(result.success).toBe(false)
  })

  it('odrzuca niepoprawną datę, SLA 0 dni i pustą nazwę', () => {
    expect(processSchema.safeParse({ ...base, updatedAt: '2026-13-40' }).success).toBe(false)
    expect(processSchema.safeParse({ ...base, updatedAt: '02.10.2026' }).success).toBe(false)
    expect(
      processSchema.safeParse({
        ...base,
        steps: [{ name: 'Rejestracja', role: 'Pracownik', slaDays: 0 }],
      }).success,
    ).toBe(false)
    expect(processSchema.safeParse({ ...base, name: '   ' }).success).toBe(false)
    expect(processSchema.safeParse(base).success).toBe(true)
  })
})
