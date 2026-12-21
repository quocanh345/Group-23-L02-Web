import * as z from 'zod'
import { normalizeText } from '../../lib/normalize-text.js'
import { createQuestionSchema } from '../questions/question.schema.js'

export const generateQuestionsSchema = z.object({
  text: z.string().trim().min(100).max(20000),

  count: z.number().int().min(1).max(20),

  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),

  topic: z.string().trim().max(100).optional(),
})

export type GenerateQuestionsInput = z.infer<typeof generateQuestionsSchema>

function normalizeForComparison(text: string): string {
  return normalizeText(text).replace(/\s+/g, ' ').replace(/[“”]/g, '"').trim()
}

export const generatedQuestionSchema = createQuestionSchema.extend({
  sourceExcerpt: z.string().trim().min(1).max(2000),
})

export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>

export function createGeneratedQuestionsResponseSchema(
  input: GenerateQuestionsInput,
) {
  const normalizedText = normalizeForComparison(input.text)

  return z
    .object({
      questions: z.array(z.unknown()),
    })
    .transform(({ questions }) => {
      const validQuestions: GeneratedQuestion[] = []

      for (const question of questions) {
        let candidate = question

        if (
          input.difficulty &&
          typeof question === 'object' &&
          question !== null &&
          !Array.isArray(question)
        ) {
          candidate = {
            ...question,
            difficulty: input.difficulty,
          }
        }

        const parsed = generatedQuestionSchema.safeParse(candidate)

        if (!parsed.success) {
          continue
        }

        const data = parsed.data

        const excerpt = normalizeForComparison(data.sourceExcerpt)

        if (!excerpt || !normalizedText.includes(excerpt)) {
          continue
        }

        validQuestions.push({
          ...data,
          difficulty: data.difficulty ?? 'medium',
        })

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
