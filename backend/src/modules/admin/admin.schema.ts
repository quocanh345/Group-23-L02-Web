import * as z from 'zod'
import { paginationQuerySchema } from '../../lib/common.schema.js'

const roleSchema = z.enum(['learner', 'admin'])

export const listUserQuerySchema = paginationQuerySchema
  .extend({
    q: z.string().trim().optional(),
    role: roleSchema.optional(),
    sort: z.enum(['createdAt', '-createdAt']).default('-createdAt'),
  })
  .refine(({ page, pageSize }) => (page - 1) * pageSize <= 2147483647, {
    path: ['page'],
    message: 'Số trang quá lớn',
  })

export const updateUserRoleSchema = z.object({
  role: roleSchema,
})

// Hỗ trợ hôm nay (1), 7 ngày và 30 ngày gần nhất theo giờ Việt Nam
export const aiUsageStatsQuerySchema = z.object({
  days: z
    .enum(['1', '7', '30'], {
      error: 'Tham số days chỉ hỗ trợ 1, 7 hoặc 30',
    })
    .default('7')
    .transform((value) => Number(value) as 1 | 7 | 30),
})

export type ListUsersQuery = z.infer<typeof listUserQuerySchema>

export type UpdateUserRole = z.infer<typeof updateUserRoleSchema>

export type AiUsageStatsQuery = z.infer<typeof aiUsageStatsQuerySchema>
