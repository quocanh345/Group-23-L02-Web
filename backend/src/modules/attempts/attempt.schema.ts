import * as z from 'zod'
import { paginationQuerySchema, idSchema } from '../../lib/common.schema.js'

export const createAttemptSchema = z
  .object({
    // Không dùng idSchema (z.coerce) cho body: coerce biến true thành 1
    setId: z.number().int().positive().max(2147483647),
    mode: z.enum(['practice', 'exam']),
    timeLimitSec: z
      .number()
      .int()
      .min(60, 'Tối thiểu 60 giây (1 phút)')
      .max(10800, 'Tối đa 10800 giây (3 giờ)')
      .nullable()
      .optional(),
  })
  // Luật liên quan 2 trường nên gắn vào cả object; path chỉ ra trường bị lỗi
  .refine((data) => data.mode !== 'exam' || data.timeLimitSec != null, {
    path: ['timeLimitSec'],
    message: 'Thi thử phải có thời gian làm bài',
  })
  .refine((data) => data.mode !== 'practice' || data.timeLimitSec == null, {
    path: ['timeLimitSec'],
    message: 'Ôn tập không giới hạn thời gian, hãy bỏ trống',
  })

export const createAnswerSchema = z.object({
  questionId: z.number().int().positive().max(2147483647),
  selectedOptionId: z.number().int().positive().max(2147483647).nullable(),
})

export type CreateAnswer = z.infer<typeof createAnswerSchema>

export type CreateAttempt = z.infer<typeof createAttemptSchema>

const sortSchema = z
  .enum(['startedAt', '-startedAt', 'score', '-score'])
  .default('-startedAt')

export const listAttemptsQuerySchema = paginationQuerySchema.extend({
  setId: idSchema.optional(),
  subjectId: idSchema.optional(),
  mode: z.enum(['practice', 'exam']).optional(),
  status: z.enum(['in_progress', 'submitted']).optional(),
  sort: sortSchema,
})

export type ListAttemptsQuery = z.infer<typeof listAttemptsQuerySchema>
