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

export type ListUsersQuery = z.infer<typeof listUserQuerySchema>

export type UpdateUserRole = z.infer<typeof updateUserRoleSchema>
