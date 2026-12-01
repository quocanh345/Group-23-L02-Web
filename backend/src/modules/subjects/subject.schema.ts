import * as z from 'zod'
import { paginationQuerySchema } from '../../lib/common.schema.js'

const description = z.string().max(2000).optional().nullable()
const name = z.string().trim().min(1).max(150)

export const createSubjectSchema = z.object({
  name,
  description: description,
})

export type CreateSubject = z.infer<typeof createSubjectSchema>

export const updateSubjectSchema = z.object({
  name: name.optional(),
  description: description,
})

export type UpdateSubject = z.infer<typeof updateSubjectSchema>

export const listSubjectsQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().optional(),
  sort: z
    .enum(['name', '-name', 'createdAt', '-createdAt'])
    .default('-createdAt'),
})

export type ListSubjectsQuery = z.infer<typeof listSubjectsQuerySchema>
