import { AppError } from '../../lib/errors.js'
import { questionService } from '../questions/question.service.js'
import { aiQuotaService } from './ai-quota.service.js'
import { callAiJson } from './ai.service.js'
import { SOLVE_QUESTION_PROMPT, SOLVE_BATCH_PROMPT } from './ai-solve.prompt.js'
import {
  AI_SOLVE_BATCH_MAX_CHARS,
  createSolveBatchResponseSchema,
  createSolveResponseSchema,
  type SolveBatchInput,
  type SolveQuestionInput,
} from './ai-solve.schema.js'

function labelQuestionOptions<T>(options: T[]) {
  return options.map((option, index) => ({
    ...option,
    label: String.fromCharCode(65 + index),
  }))
}

function calculateBatchContentLength(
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

async function solveQuestion(userId: number, input: SolveQuestionInput) {
  // Lấy câu hỏi và kiểm tra quyền sở hữu
  const question = await questionService.findById(userId, input.questionId)

  // Gán nhãn A, B, C... theo thứ tự lựa chọn
  const labeledOptions = labelQuestionOptions(question.options)

  // Chỉ gửi nhãn và nội dung lựa chọn cho AI
  const aiInput = {
    content: question.content,
    options: labeledOptions.map(({ label, content }) => ({
      label,
      content,
    })),
  }

  const labels = labeledOptions.map((option) => option.label)

  const responseSchema = createSolveResponseSchema(labels)

  // Kiểm tra quota và gọi AI
  const { result, quota } = await aiQuotaService.runWithQuota(
    userId,
    'solve',
    async () => {
      const answer = await callAiJson(
        SOLVE_QUESTION_PROMPT,
        JSON.stringify(aiInput),
        responseSchema,
      )

      // Ánh xạ nhãn AI trả về sang lựa chọn thực tế
      const suggestedOption = labeledOptions.find(
        (option) => option.label === answer.suggestedLabel,
      )

      if (!suggestedOption) {
        throw new AppError(
          'AI_PROVIDER_ERROR',
          'AI đề xuất đáp án không hợp lệ',
        )
      }

      return {
        suggestedOptionId: suggestedOption.id,
        explanation: answer.explanation,
        matchesSavedAnswer: suggestedOption.isCorrect,
      }
    },
  )

  return {
    questionId: question.id,
    ...result,
    quota,
  }
}

async function solveBatch(userId: number, input: SolveBatchInput) {
  // Kiểm tra tồn tại và quyền sở hữu với mọi ID trước khi kiểm tra quota hay gọi AI
  const questions = await questionService.findByIds(userId, input.questionIds)

  const totalChars = calculateBatchContentLength(questions)
  if (totalChars > AI_SOLVE_BATCH_MAX_CHARS) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Nội dung nhóm câu hỏi vượt quá giới hạn ${AI_SOLVE_BATCH_MAX_CHARS} ký tự`,
      [
        {
          field: 'questionIds',
          message: `Tổng nội dung câu hỏi và lựa chọn không được vượt quá ${AI_SOLVE_BATCH_MAX_CHARS} ký tự`,
        },
      ],
    )
  }

  const preparedQuestions = questions.map((question) => ({
    question,
    labeledOptions: labelQuestionOptions(question.options),
  }))

  const allowedLabelsByQuestionId = new Map(
    preparedQuestions.map(({ question, labeledOptions }) => [
      question.id,
      labeledOptions.map((option) => option.label),
    ]),
  )

  // Chỉ gửi questionId, nội dung và các lựa chọn; không gửi đáp án đúng đang lưu
  const aiInput = {
    questions: preparedQuestions.map(({ question, labeledOptions }) => ({
      questionId: question.id,
      content: question.content,
      options: labeledOptions.map(({ label, content }) => ({
        label,
        content,
      })),
    })),
  }

  const responseSchema = createSolveBatchResponseSchema(
    allowedLabelsByQuestionId,
  )

  const { result, quota } = await aiQuotaService.runWithQuota(
    userId,
    'solve',
    async () => {
      const answer = await callAiJson(
        SOLVE_BATCH_PROMPT,
        JSON.stringify(aiInput),
        responseSchema,
      )

      // Dùng Map để ánh xạ theo questionId, đảm bảo đúng thứ tự đầu vào ngay cả khi AI đảo thứ tự
      const aiResultByQuestionId = new Map(
        answer.results.map((item) => [item.questionId, item]),
      )

      return preparedQuestions.map(({ question, labeledOptions }) => {
        const aiItem = aiResultByQuestionId.get(question.id)

        if (!aiItem) {
          throw new AppError(
            'AI_PROVIDER_ERROR',
            'AI trả thiếu kết quả cho câu hỏi trong nhóm',
          )
        }

        if (aiItem.status === 'insufficient_context') {
          return {
            questionId: question.id,
            status: 'insufficient_context' as const,
            suggestedOptionId: null,
            explanation: aiItem.explanation,
            matchesSavedAnswer: null,
          }
        }

        const suggestedOption = labeledOptions.find(
          (option) => option.label === aiItem.suggestedLabel,
        )

        if (!suggestedOption) {
          throw new AppError(
            'AI_PROVIDER_ERROR',
            'AI đề xuất đáp án không hợp lệ',
          )
        }

        return {
          questionId: question.id,
          status: 'solved' as const,
          suggestedOptionId: suggestedOption.id,
          explanation: aiItem.explanation,
          matchesSavedAnswer: suggestedOption.isCorrect,
        }
      })
    },
  )

  return {
    results: result,
    quota,
  }
}

export const aiSolveService = {
  solveQuestion,
  solveBatch,
}
