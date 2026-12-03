import * as z from 'zod'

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

export type CreateAttempt = z.infer<typeof createAttemptSchema>
