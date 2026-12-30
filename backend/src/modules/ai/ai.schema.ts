import * as z from 'zod'
import { normalizeText } from '../../lib/normalize-text.js'
import {
  createQuestionSchema,
  type CreateQuestion,
} from '../questions/question.schema.js'
import { hasVietnameseLetters } from './ai-language.js'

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

export const createReviewSetSchema = z.object({
  subjectId: z.number().int().positive().max(2147483647),

  title: z.string().trim().min(1).max(200).optional(),

  wrongQuestionIds: z
    .array(z.number().int().positive().max(2147483647))
    .min(1)
    .max(30)
    .optional(),
  topic: z.string().trim().min(1).max(100).optional(),

  wrongQuestionCount: z.number().int().min(1).max(30),

  newQuestionCount: z.number().int().min(0).max(20).default(0),
})

export type CreateReviewSetInput = z.infer<typeof createReviewSetSchema>

// Không xét lựa chọn vì lựa chọn có thể chỉ là code hoặc giá trị như "null"
function isVietnameseQuestion(question: CreateQuestion): boolean {
  return (
    hasVietnameseLetters(question.content) &&
    (!question.explanation?.trim() ||
      hasVietnameseLetters(question.explanation))
  )
}

type ReviewQuestionsOptions = {
  // Bỏ câu có nội dung hoặc giải thích không viết bằng tiếng Việt
  requireVietnamese?: boolean
}

// Kiểm tra từng câu AI trả về: câu lỗi, trùng câu gốc, trùng câu trước,
// có lựa chọn trùng hoặc sai ngôn ngữ thì bỏ riêng câu đó. Lấy tối đa `count` câu.
export function createReviewQuestionsResponseSchema(
  count: number,
  originalContents: string[],
  { requireVietnamese = false }: ReviewQuestionsOptions = {},
) {
  const normalize = (content: string) =>
    normalizeForComparison(content).toLowerCase()

  const originals = new Set(originalContents.map(normalize))

  return z
    .object({
      questions: z.array(z.unknown()),
    })
    .transform(({ questions }) => {
      const seen = new Set(originals)
      const validQuestions: CreateQuestion[] = []

      for (const question of questions) {
        const parsed = createQuestionSchema.safeParse(question)

        if (!parsed.success) {
          continue
        }

        if (requireVietnamese && !isVietnameseQuestion(parsed.data)) {
          continue
        }

        const content = normalize(parsed.data.content)

        if (seen.has(content)) {
          continue
        }

        const options = parsed.data.options.map((option) =>
          normalize(option.content),
        )

        if (new Set(options).size !== options.length) {
          continue
        }

        seen.add(content)
        validQuestions.push(parsed.data)

        if (validQuestions.length >= count) {
          break
        }
      }

      return {
        questions: validQuestions,
      }
    })
    .refine((data) => data.questions.length > 0, {
      message: 'AI không sinh được câu hỏi ôn tập hợp lệ',
    })
}
