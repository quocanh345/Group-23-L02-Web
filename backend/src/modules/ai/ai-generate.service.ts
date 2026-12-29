import { aiQuotaService } from './ai-quota.service.js'
import { callAiJson } from './ai.service.js'
import { GENERATE_QUESTIONS_PROMPT } from './ai.prompt.js'
import {
  createGeneratedQuestionsResponseSchema,
  type GenerateQuestionsInput,
} from './ai.schema.js'

async function generateQuestions(
  userId: number,
  input: GenerateQuestionsInput,
) {
  const responseSchema = createGeneratedQuestionsResponseSchema(input)

  const { result, quota } = await aiQuotaService.runWithQuota(
    userId,
    'generate',
    () =>
      // Suy luận ít để câu trả lời ngắn, không bị cắt ngang khi sinh nhiều câu
      callAiJson(
        GENERATE_QUESTIONS_PROMPT,
        JSON.stringify(input),
        responseSchema,
        { lightReasoning: true },
      ),
  )

  return {
    questions: result.questions,
    quota,
  }
}

export const aiGenerateService = {
  generateQuestions,
}
