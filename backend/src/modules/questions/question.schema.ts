import * as z from 'zod'
import { idSchema, paginationQuerySchema } from '../../lib/common.schema.js'

export const subjectIdParamSchema = z.object({ subjectId: idSchema })

const difficulty = z.enum(['easy', 'medium', 'hard'])

const options = z
  .array(
    z.object({
      content: z.string().trim().min(1).max(1000),
      isCorrect: z.boolean(),
    }),
  )
  .min(2)
  .max(6)
  .refine(
    (options) => options.filter((option) => option.isCorrect).length === 1,
    { message: 'Phải có đúng 1 đáp án đúng' },
  )

export const createQuestionSchema = z.object({
  content: z.string().trim().min(1).max(5000),
  explanation: z.string().max(5000).optional().nullable(),
  topic: z.string().trim().max(100).optional().nullable(),
  difficulty: difficulty.optional(),
  options: options,
})

export type CreateQuestion = z.infer<typeof createQuestionSchema>

export const listQuestionsQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().optional(),
  topic: z.string().trim().optional(),
  difficulty: difficulty.optional(),
  source: z.enum(['manual', 'ai']).optional(),
  sort: z
    .enum(['createdAt', '-createdAt', 'updatedAt', '-updatedAt'])
    .default('-createdAt'),
})

export type ListQuestionsQuery = z.infer<typeof listQuestionsQuerySchema>

export const questionImagesSchema = z
  .array(z.string().min(1))
  .max(3, 'Mỗi câu hỏi chỉ được có tối đa 3 hình ảnh')

export const updateQuestionSchema = createQuestionSchema
  .extend({
    images: questionImagesSchema,
  })
  .partial()

export type UpdateQuestion = z.infer<typeof updateQuestionSchema>

// Một câu trong danh sách thêm nhiều câu: như câu tạo lẻ, thêm source và sourceExcerpt
export const bulkQuestionSchema = createQuestionSchema.extend({
  source: z.enum(['manual', 'ai']).optional(),
  sourceExcerpt: z.string().max(2000).optional().nullable(),
})

export type BulkQuestion = z.infer<typeof bulkQuestionSchema>

// Body của POST /api/subjects/:subjectId/questions/bulk
export const bulkCreateQuestionsSchema = z.object({
  questions: z.array(bulkQuestionSchema).min(1).max(100),
})

export type BulkCreateQuestions = z.infer<typeof bulkCreateQuestionsSchema>

export const parseQuestionsSchema = z.object({
  text: z.string().max(50000).trim().min(1),
})
