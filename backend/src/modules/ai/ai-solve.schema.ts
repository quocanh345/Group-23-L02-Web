import * as z from 'zod'

export const AI_SOLVE_BATCH_MAX_QUESTIONS = 10
export const AI_SOLVE_BATCH_MAX_CHARS = 20000

const questionIdSchema = z.number().int().positive().max(2147483647)

export const solveQuestionSchema = z.object({
  questionId: questionIdSchema,
})

export type SolveQuestionInput = z.infer<typeof solveQuestionSchema>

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
})

export type SolveBatchInput = z.infer<typeof solveBatchSchema>

export function createSolveResponseSchema(labels: string[]) {
  return z.object({
    suggestedLabel: z
      .string()
      .trim()
      .toUpperCase()
      .refine((label) => labels.includes(label), {
        message: 'Nhãn đáp án AI đề xuất không thuộc câu hỏi',
      }),

    explanation: z.string().trim().min(1).max(5000),
  })
}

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
