import { z } from 'zod'

const textSchema = (max: number) => z.string().trim().min(1).max(max)

export const processStepSchema = z.object({
  name: textSchema(100),
  role: textSchema(100),
  /** Warunek, po spełnieniu którego etap jest wymagany (np. „kwota brutto > 10 000 PLN”). */
  condition: textSchema(100).optional(),
  /** Czas na wykonanie etapu w dniach; `null` – bez terminu. */
  slaDays: z.number().int().min(1).max(365).nullable(),
})

export const processThresholdSchema = z.object({
  /** Zakres wartości, np. „do 5 000 PLN”. */
  range: textSchema(100),
  /** Akceptujący dla zakresu, np. „HoD, księgowość”. */
  approvers: textSchema(200),
})

export const processSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  name: textSchema(100),
  /** Rodzaje dokumentów objęte procesem. */
  appliesTo: z.array(textSchema(100)).min(1).max(20),
  version: z.string().regex(/^\d{1,3}\.\d{1,3}$/),
  owner: textSchema(100),
  updatedAt: z.iso.date(),
  /** Liczba dokumentów aktualnie w obiegu tego procesu. */
  activeDocuments: z.number().int().min(0).max(1_000_000),
  steps: z.array(processStepSchema).min(1).max(30),
  conditions: z.array(textSchema(500)).max(50),
  thresholds: z.object({
    /** Podstawa progów, np. „Wg kwoty brutto”. */
    basis: textSchema(100),
    entries: z.array(processThresholdSchema).max(20),
  }),
})

export const processListSchema = z.object({
  processes: z
    .array(processSchema)
    .max(100)
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, {
      message: 'Zduplikowany proces',
    }),
})
