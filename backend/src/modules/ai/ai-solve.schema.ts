import * as z from 'zod'
import { idSchema } from '../../lib/common.schema.js'

export const AI_SOLVE_BATCH_MAX_QUESTIONS = 10
export const AI_SOLVE_BATCH_MAX_CHARS = 20000
export const AI_SAVED_SOLUTIONS_MAX_QUESTIONS = 200
export const AI_VISION_MAX_IMAGES_PER_QUESTION = 3
export const AI_VISION_MAX_IMAGES_PER_REQUEST = 6
export const AI_VISION_MAX_TOTAL_IMAGE_BYTES = 3 * 1024 * 1024

const questionIdSchema = z.number().int().positive().max(2147483647)

export const aiSolutionDetailLevelSchema = z.enum(['concise', 'detailed'])

export const solveQuestionSchema = z.object({
  questionId: questionIdSchema,
  detailLevel: aiSolutionDetailLevelSchema.optional().default('concise'),
})

export type SolveQuestionInput = z.infer<typeof solveQuestionSchema>

export function calculateBatchContentLength(
  questions: { content: string; options: { content: string }[] }[],
): number {
  return questions.reduce((total, question) => {
    const optionsLength = question.options.reduce(
      (sum, option) => sum + option.content.length,
      0,
    )
    return total + question.content.length + optionsLength
  }, 0)
}

export const solveBatchSchema = z.object({
  questionIds: z
    .array(questionIdSchema)
    .min(1, 'Cần chọn ít nhất 1 câu hỏi')
    .max(
      AI_SOLVE_BATCH_MAX_QUESTIONS,
      `Mỗi nhóm chỉ được giải tối đa ${AI_SOLVE_BATCH_MAX_QUESTIONS} câu hỏi`,
    )
    .refine((ids) => new Set(ids).size === ids.length, {
      message: 'Danh sách câu hỏi không được trùng lặp',
    }),
  detailLevel: aiSolutionDetailLevelSchema.optional().default('concise'),
})

export type SolveBatchInput = z.infer<typeof solveBatchSchema>

const solveDraftOptionSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Nội dung lựa chọn không được để trống')
    .max(1000, 'Nội dung lựa chọn tối đa 1000 ký tự'),
})

export const solveDraftItemSchema = z.object({
  draftId: z
    .string()
    .trim()
    .min(1, 'ID tạm không được để trống')
    .max(100, 'ID tạm tối đa 100 ký tự'),
  content: z
    .string()
    .trim()
    .min(1, 'Nội dung câu hỏi không được để trống')
    .max(5000, 'Nội dung câu hỏi tối đa 5000 ký tự'),
  options: z
    .array(solveDraftOptionSchema)
    .min(2, 'Mỗi câu hỏi cần có từ 2 đến 6 lựa chọn')
    .max(6, 'Mỗi câu hỏi cần có từ 2 đến 6 lựa chọn'),
  hasImage: z.boolean().optional().default(false),
  images: z
    .array(z.string().min(1))
    .max(
      AI_VISION_MAX_IMAGES_PER_QUESTION,
      `Mỗi câu hỏi chỉ được có tối đa ${AI_VISION_MAX_IMAGES_PER_QUESTION} hình ảnh`,
    )
    .optional()
    .default([]),
})

export type SolveDraftItemInput = z.infer<typeof solveDraftItemSchema>

export const solveDraftsSchema = z.object({
  drafts: z
    .array(solveDraftItemSchema)
    .min(1, 'Cần gửi ít nhất 1 câu hỏi nháp')
    .max(
      AI_SOLVE_BATCH_MAX_QUESTIONS,
      `Mỗi nhóm chỉ được giải tối đa ${AI_SOLVE_BATCH_MAX_QUESTIONS} câu hỏi`,
    )
    .refine(
      (drafts) =>
        new Set(drafts.map((draft) => draft.draftId)).size === drafts.length,
      {
        message: 'ID tạm của câu hỏi nháp không được trùng lặp',
      },
    )
    .refine(
      (drafts) =>
        calculateBatchContentLength(drafts) <= AI_SOLVE_BATCH_MAX_CHARS,
      {
        message: `Tổng nội dung câu hỏi và lựa chọn không được vượt quá ${AI_SOLVE_BATCH_MAX_CHARS} ký tự`,
      },
    ),
  detailLevel: aiSolutionDetailLevelSchema.optional().default('concise'),
})

export type SolveDraftsInput = z.infer<typeof solveDraftsSchema>

const queryQuestionIdsSchema = z
  .union([z.string(), z.array(z.string())])
  .transform((raw) =>
    (Array.isArray(raw) ? raw : [raw])
      .flatMap((item) => item.split(','))
      .map((item) => item.trim())
      .filter((item) => item.length > 0),
  )
  .pipe(
    z
      .array(
        z
          .string()
          .regex(/^\d+$/, 'ID câu hỏi phải là số nguyên dương')
          .transform(Number)
          .pipe(questionIdSchema),
      )
      .min(1, 'Cần truyền ít nhất 1 ID câu hỏi')
      .max(
        AI_SAVED_SOLUTIONS_MAX_QUESTIONS,
        `Chỉ được truy vấn tối đa ${AI_SAVED_SOLUTIONS_MAX_QUESTIONS} câu hỏi một lần`,
      )
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'Danh sách câu hỏi không được trùng lặp',
      }),
  )

export const getSavedSolutionsQuerySchema = z
  .object({
    setId: idSchema.optional(),
    questionIds: queryQuestionIdsSchema.optional(),
    detailLevel: aiSolutionDetailLevelSchema.optional(),
  })
  .superRefine((data, ctx) => {
    const hasSetId = data.setId !== undefined
    const hasQuestionIds = data.questionIds !== undefined

    if (hasSetId === hasQuestionIds) {
      ctx.addIssue({
        code: 'custom',
        path: ['setId'],
        message: 'Cần truyền đúng một trong hai tham số setId hoặc questionIds',
      })
    }
  })

export type GetSavedSolutionsQuery = z.infer<
  typeof getSavedSolutionsQuerySchema
>

const solveBatchAiItemSchema = z.object({
  questionId: questionIdSchema,
  status: z.enum(['solved', 'insufficient_context']),
  suggestedLabel: z
    .string()
    .trim()
    .toUpperCase()
    .nullable()
    .optional()
    .transform((value) => (value ? value : null)),
  explanation: z.string().trim().min(1).max(5000),
})

export function createSolveBatchResponseSchema(
  allowedLabelsByQuestionId: ReadonlyMap<number, readonly string[]>,
) {
  return z
    .object({
      results: z.array(solveBatchAiItemSchema),
    })
    .superRefine((data, ctx) => {
      const seenIds = new Set<number>()

      data.results.forEach((item, index) => {
        const allowedLabels = allowedLabelsByQuestionId.get(item.questionId)

        if (!allowedLabels) {
          ctx.addIssue({
            code: 'custom',
            path: ['results', index, 'questionId'],
            message: 'questionId không thuộc nhóm câu hỏi đã gửi',
          })
          return
        }

        if (seenIds.has(item.questionId)) {
          ctx.addIssue({
            code: 'custom',
            path: ['results', index, 'questionId'],
            message: 'questionId bị trùng trong kết quả AI',
          })
          return
        }

        seenIds.add(item.questionId)

        if (item.status === 'solved') {
          if (
            !item.suggestedLabel ||
            !allowedLabels.includes(item.suggestedLabel)
          ) {
            ctx.addIssue({
              code: 'custom',
              path: ['results', index, 'suggestedLabel'],
              message: 'Nhãn đáp án AI đề xuất không thuộc câu hỏi',
            })
          }
        } else if (item.suggestedLabel !== null) {
          ctx.addIssue({
            code: 'custom',
            path: ['results', index, 'suggestedLabel'],
            message: 'Câu thiếu dữ kiện không được có nhãn đáp án đề xuất',
          })
        }
      })

      if (seenIds.size !== allowedLabelsByQuestionId.size) {
        ctx.addIssue({
          code: 'custom',
          path: ['results'],
          message: 'Kết quả AI bị thiếu câu hỏi so với nhóm đã gửi',
        })
      }
    })
}
