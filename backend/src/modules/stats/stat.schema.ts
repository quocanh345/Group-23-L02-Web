import * as z from 'zod'
import { idSchema, paginationQuerySchema } from '../../lib/common.schema.js'

export const wrongStatSchema = paginationQuerySchema.extend({
  subjectId: idSchema.optional(),
  // Khớp chính xác với chủ đề của câu, nên không trim
  topic: z.string().min(1).max(100).optional(),
  minWrong: z.coerce.number().int().min(1).max(2147483647).default(1),
  sort: z
    .enum([
      'wrongCount',
      '-wrongCount',
      'lastWrongAt',
      '-lastWrongAt',
      'wrongRate',
      '-wrongRate',
    ])
    .default('-wrongCount'),
})

export type WrongStatQuery = z.infer<typeof wrongStatSchema>

export const overviewStatSchema = z.object({
  subjectId: idSchema.optional(),
  mode: z.enum(['practice', 'exam']).optional(),
})

export type OverviewStatQuery = z.infer<typeof overviewStatSchema>
