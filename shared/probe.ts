import { z } from 'zod'

export const model = '@cf/zai-org/glm-4.7-flash'
export const toolName = 'profile_table'
export const summarySchema = z.object({
  rows: z.number().int().min(1).max(100),
  emptyCells: z.number().int().min(0).max(200),
}).strict()
export type Summary = z.infer<typeof summarySchema>

export const callSchema = z.object({
  id: z.string().min(1).max(200),
  type: z.literal('function'),
  function: z.object({
    name: z.literal(toolName),
    arguments: z.string().max(100).refine(value => {
      try { return z.object({}).strict().safeParse(JSON.parse(value)).success }
      catch { return false }
    }),
  }),
})

export const probeRequest = z.discriminatedUnion('turn', [
  z.object({ turn: z.literal('start') }).strict(),
  z.object({ turn: z.literal('finish'), call: callSchema, summary: summarySchema }).strict(),
])
