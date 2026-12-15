import * as z from 'zod'
import { createQuestionSchema } from '../questions/question.schema.js'

export const generateQuestionsSchema = z.object({
  text: z.string().max(20000).trim().min(100),

  count: z.number().int().min(1).max(20),

  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),

  topic: z.string().trim().max(100).optional(),
})

export type GenerateQuestionsInput = z.infer<typeof generateQuestionsSchema>

export const generatedQuestionSchema = createQuestionSchema.extend({
  sourceExcerpt: z.string().trim().min(1).max(2000),
})

export type GeneratedQuestions = z.infer<typeof generatedQuestionSchema>

export function createGeneratedQuestionsResponseSchema(
  input: GenerateQuestionsInput,
) {
  return z
    .object({
      questions: z.array(z.unknown()),
    })
    .transform(({ questions }) => {
      const validQuestions: GeneratedQuestions[] = []

      for (const question of questions) {
        const parsed = generatedQuestionSchema.safeParse(question)

        if (!parsed.success) {
          continue
        }

        const data = parsed.data

        if (!input.text.includes(data.sourceExcerpt)) {
          continue
        }

        if (input.difficulty && data.difficulty !== input.difficulty) {
          continue
        }

        validQuestions.push(data)

        if (validQuestions.length >= input.count) {
          break
        }
      }

      return {
        questions: validQuestions,
      }
    })
    .refine((data) => data.questions.length > 0, {
      message: 'AI không sinh được câu hỏi hợp lệ',
    })
}
