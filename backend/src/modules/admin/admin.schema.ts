import * as z from 'zod'
import { paginationQuerySchema } from '../../lib/common.schema.js'

const roleSchema = z.enum(['learner', 'admin'])

const statusSchema = z.enum(['active', 'locked'])

export const listUserQuerySchema = paginationQuerySchema
  .extend({
    q: z.string().trim().optional(),
    role: roleSchema.optional(),
    status: statusSchema.optional(),
    sort: z.enum(['createdAt', '-createdAt']).default('-createdAt'),
  })
  .refine(({ page, pageSize }) => (page - 1) * pageSize <= 2147483647, {
    path: ['page'],
    message: 'Số trang quá lớn',
  })

export const updateUserRoleSchema = z.object({
  role: roleSchema,
})

export const updateUserStatusSchema = z.object({
  status: statusSchema,
})

export type ListUsersQuery = z.infer<typeof listUserQuerySchema>

export type UpdateUserRole = z.infer<typeof updateUserRoleSchema>

export type UpdateUserStatus = z.infer<typeof updateUserStatusSchema>
