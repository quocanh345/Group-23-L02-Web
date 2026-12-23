import { AppError } from '../../lib/errors.js'
import { questionService } from '../questions/question.service.js'
import { aiQuotaService } from './ai-quota.service.js'
import { callAiJson } from './ai.service.js'
import { SOLVE_QUESTION_PROMPT } from './ai-solve.prompt.js'
import {
  createSolveResponseSchema,
  type SolveQuestionInput,
} from './ai-solve.schema.js'

async function solveQuestion(userId: number, input: SolveQuestionInput) {
  // Lấy câu hỏi và kiểm tra quyền sở hữu
  const question = await questionService.findById(userId, input.questionId)

  // Gán nhãn A, B, C... theo thứ tự lựa chọn
  const labeledOptions = question.options.map((option, index) => ({
    ...option,
    label: String.fromCharCode(65 + index),
  }))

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

export const aiSolveService = {
  solveQuestion,
}
