import * as z from 'zod'
import { idSchema, paginationQuerySchema } from '../../lib/common.schema.js'
import { createQuestionSchema } from '../questions/question.schema.js'

export const subjectIdParamSchema = z.object({
  subjectId: idSchema,
})

const questionIds = z
  .array(z.number().int().positive().max(2147483647))
  .min(1, 'Đề phải có ít nhất 1 câu hỏi')
  .max(200, 'Đề chỉ được có tối đa 200 câu hỏi')
  .refine((ids) => new Set(ids).size === ids.length, {
    message: 'Danh sách câu hỏi không được trùng lặp',
  })

export const createQuestionSetSchema = z.object({
  title: z.string().trim().min(1).max(200),
  questionIds,
})

export type CreateQuestionSet = z.infer<typeof createQuestionSetSchema> //Tự tạo kiểu TypeScript từ Zod schema, tránh phải khai báo lại

export const updateQuestionSetSchema = createQuestionSetSchema.partial()

export type UpdateQuestionSet = z.infer<typeof updateQuestionSetSchema>

const sortSchema = z
  .enum(['title', '-title', 'createdAt', '-createdAt'])
  .default('-createdAt')

export const listQuestionSetsQuerySchema = paginationQuerySchema.extend({
  type: z.enum(['manual', 'ai', 'review']).optional(),
  sort: sortSchema,
})

export type ListQuestionSetsQuery = z.infer<typeof listQuestionSetsQuerySchema>

const importQuestionSchema = createQuestionSchema.extend({
  images: z
    .array(z.string().min(1))
    .max(3, 'Mỗi câu hỏi chỉ được có tối đa 3 hình ảnh')
    .optional(),
})

export const importQuestionSetSchema = z.object({
  title: createQuestionSetSchema.shape.title,

  questions: z
    .array(importQuestionSchema)
    .min(1, 'Đề phải có ít nhất 1 câu hỏi')
    .max(100, 'Mỗi lần nhập tối đa 100 câu hỏi'),
})

export type ImportQuestionSet = z.infer<typeof importQuestionSetSchema>

export const shareQuestionSetSchema = z.object({
  regenerate: z.boolean().optional().default(false),
})

export type ShareQuestionSet = z.infer<typeof shareQuestionSetSchema>

export const shareCodeParamSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{6,32}$/, 'Mã chia sẻ không hợp lệ'),
})

export const cloneSharedSetSchema = z
  .object({
    subjectId: z.number().int().positive().max(2147483647).optional(),
    newSubjectName: z.string().trim().min(1).max(150).optional(),
    title: createQuestionSetSchema.shape.title.optional(),
  })
  .refine(
    (data) =>
      (data.subjectId !== undefined) !== (data.newSubjectName !== undefined),
    {
      message: 'Vui lòng chọn môn học có sẵn hoặc nhập tên môn học mới',
      path: ['subjectId'],
    },
  )

export type CloneSharedSet = z.infer<typeof cloneSharedSetSchema>
