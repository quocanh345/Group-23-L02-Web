import { questionService } from '../questions/question.service.js'
import { aiQuotaService } from './ai-quota.service.js'
import { callAiJson } from './ai.service.js'
import { SOLVE_QUESTION_PROMPT } from './ai-solve.prompt.js'
import {
  createSolveResponseSchema,
  type SolveQuestionInput,
} from './ai-solve.schema.js'

async function solveQuestion(userId: number, input: SolveQuestionInput) {
  //Lấy câu hỏi và kiểm tra quyền sở hữu
  const question = await questionService.findById(userId, input.questionId)

  const aiInput = {
    content: question.content,
    options: question.options.map((option) => ({
      id: option.id,
      content: option.content,
    })),
  }

  const optionIds = question.options.map((option) => option.id)

  const responseSchema = createSolveResponseSchema(optionIds)

  //Kiểm tra quota, gọi AI và ghi lượt nếu thành công
  const { result, quota } = await aiQuotaService.runWithQuota(
    userId,
    'solve',
    () =>
      callAiJson(
        SOLVE_QUESTION_PROMPT,
        JSON.stringify(aiInput),
        responseSchema,
      ),
  )

  //So sánh lựa chọn AI đề xuất với đáp án đúng đang lưu
  const matchesSavedAnswer = question.options.some(
    (option) => option.id === result.suggestedOptionId && option.isCorrect,
  )

  return {
    questionId: question.id,
    suggestedOptionId: result.suggestedOptionId,
    explanation: result.explanation,
    matchesSavedAnswer,
    quota,
  }
}

export const aiSolveService = {
  solveQuestion,
}
