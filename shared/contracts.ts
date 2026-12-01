import { z } from 'zod'

export const model = '@cf/zai-org/glm-4.7-flash'
const column = z.string().regex(/^c\d{3}$/)
const unit = z.enum(['ms', 's', 'min', 'mm', 'cm', 'm', 'g', 'kg'])
const short = z.string().max(120)
const steps = z
  .array(
    z.discriminatedUnion('op', [
      z.strictObject({ op: z.literal('trim_whitespace'), columns: z.array(column).min(1).max(40) }),
      z.strictObject({
        op: z.literal('map_values'),
        column,
        mapping: z.record(z.string(), short),
        canonical: z.array(short).min(1).max(40),
      }),
      z.strictObject({
        op: z.literal('convert_unit'),
        column,
        target: unit.exclude(['ms', 'min']),
        name: short.min(1),
        default_unit: unit.nullish().transform((v) => v ?? null),
        basis: z.string().max(500).default(''),
      }),
    ]),
  )
  .max(8)
export type Step = z.infer<typeof steps>[number]
export const recipeSchema = z.strictObject({
  version: z.literal(1),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  columns: z
    .array(z.strictObject({ id: column, name: z.string() }))
    .min(1)
    .max(40),
  missing: z.record(column, z.array(short).max(20)),
  steps,
})
export type Recipe = z.infer<typeof recipeSchema>
export const params = {
  profile_dataset: z.strictObject({ columns: z.array(column).max(40).optional() }),
  inspect_rows: z.strictObject({
    rows: z
      .array(z.string().regex(/^r\d{6}$/))
      .min(1)
      .max(12),
    columns: z.array(column).min(1).max(6),
  }),
  preview_recipe: z.strictObject({ steps }),
  finish_plan: z.strictObject({
    preview_id: z.string().min(1).max(100),
    summary: z.string().max(600),
    unresolved: z.array(z.string().max(250)).max(12),
  }),
}
export const callSchema = z.strictObject({
  id: z.string().min(1).max(160),
  type: z.literal('function'),
  function: z.strictObject({
    name: z.enum(['profile_dataset', 'inspect_rows', 'preview_recipe', 'finish_plan']),
    arguments: z.string().max(12000),
  }),
})
export type Call = z.infer<typeof callSchema>
export const requestSchema = z.strictObject({
  run: z.uuid(),
  dataset: z.string().regex(/^[a-f0-9]{64}$/),
  goal: z.string().trim().min(1).max(2000),
  context: z.string().max(24000),
  history: z.array(z.strictObject({ call: callSchema, result: z.string().max(32000) })).max(5),
})
export type History = z.infer<typeof requestSchema>['history']
