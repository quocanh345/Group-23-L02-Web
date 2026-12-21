import * as z from 'zod'

export const solveQuestionSchema = z.object({
  questionId: z.number().int().positive().max(2147483647),
})

export type SolveQuestionInput = z.infer<typeof solveQuestionSchema>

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
