import type { z } from 'zod'

import type {
  processListSchema,
  processSchema,
  processStepSchema,
  processThresholdSchema,
} from './schemas'

export type Process = z.infer<typeof processSchema>
export type ProcessStep = z.infer<typeof processStepSchema>
export type ProcessThreshold = z.infer<typeof processThresholdSchema>
export type ProcessListResponse = z.infer<typeof processListSchema>
