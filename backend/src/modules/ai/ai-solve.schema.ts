import * as z from 'zod'

export const AI_SOLVE_BATCH_MAX_QUESTIONS = 10
export const AI_SOLVE_BATCH_MAX_CHARS = 20000

const questionIdSchema = z.number().int().positive().max(2147483647)

export const solveQuestionSchema = z.object({
  questionId: questionIdSchema,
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
})

export type SolveDraftsInput = z.infer<typeof solveDraftsSchema>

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
