import { AppError } from '../../lib/errors.js'
import { questionService } from '../questions/question.service.js'
import { aiQuotaService, type AiQuota } from './ai-quota.service.js'
import { callAiJson } from './ai.service.js'
import { SOLVE_QUESTION_PROMPT, SOLVE_BATCH_PROMPT } from './ai-solve.prompt.js'
import {
  AI_SOLVE_BATCH_MAX_CHARS,
  calculateBatchContentLength,
  createSolveBatchResponseSchema,
  createSolveResponseSchema,
  type SolveBatchInput,
  type SolveDraftsInput,
  type SolveQuestionInput,
} from './ai-solve.schema.js'

const DRAFT_IMAGE_UNSUPPORTED_EXPLANATION =
  'Câu hỏi có hình minh họa đính kèm nhưng AI hiện chỉ hỗ trợ phân tích văn bản nên chưa thể đọc ảnh để đề xuất đáp án.'

type LabeledOption<T> = T & {
  label: string
  optionIndex: number
}

type BatchSolveCandidate<TOption extends { content: string }> = {
  aiQuestionId: number
  content: string
  labeledOptions: LabeledOption<TOption>[]
}

type BatchSolveOutcome<TOption extends { content: string }> =
  | {
      status: 'solved'
      suggestedOption: LabeledOption<TOption>
      explanation: string
    }
  | {
      status: 'insufficient_context'
      suggestedOption: null
      explanation: string
    }

function labelQuestionOptions<T>(options: T[]): LabeledOption<T>[] {
  return options.map((option, index) => ({
    ...option,
    label: String.fromCharCode(65 + index),
    optionIndex: index,
  }))
}

function ensureBatchContentLength(
  questions: { content: string; options: { content: string }[] }[],
  field: string,
) {
  const totalChars = calculateBatchContentLength(questions)
  if (totalChars > AI_SOLVE_BATCH_MAX_CHARS) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Nội dung nhóm câu hỏi vượt quá giới hạn ${AI_SOLVE_BATCH_MAX_CHARS} ký tự`,
      [
        {
          field,
          message: `Tổng nội dung câu hỏi và lựa chọn không được vượt quá ${AI_SOLVE_BATCH_MAX_CHARS} ký tự`,
        },
      ],
    )
  }
}

async function runBatchSolveWithQuota<TOption extends { content: string }>(
  userId: number,
  candidates: BatchSolveCandidate<TOption>[],
): Promise<{
  outcomesByAiId: Map<number, BatchSolveOutcome<TOption>>
  quota: AiQuota
}> {
  const allowedLabelsByQuestionId = new Map(
    candidates.map(({ aiQuestionId, labeledOptions }) => [
      aiQuestionId,
      labeledOptions.map((option) => option.label),
    ]),
  )

  // Chỉ gửi định danh số nguyên nội bộ, nội dung câu hỏi và các lựa chọn
  const aiInput = {
    questions: candidates.map(({ aiQuestionId, content, labeledOptions }) => ({
      questionId: aiQuestionId,
      content,
      options: labeledOptions.map(({ label, content: optionContent }) => ({
        label,
        content: optionContent,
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

      const outcomes = new Map<number, BatchSolveOutcome<TOption>>()

      for (const candidate of candidates) {
        const aiItem = aiResultByQuestionId.get(candidate.aiQuestionId)

        if (!aiItem) {
          throw new AppError(
            'AI_PROVIDER_ERROR',
            'AI trả thiếu kết quả cho câu hỏi trong nhóm',
          )
        }

        if (aiItem.status === 'insufficient_context') {
          outcomes.set(candidate.aiQuestionId, {
            status: 'insufficient_context',
            suggestedOption: null,
            explanation: aiItem.explanation,
          })
          continue
        }

        const suggestedOption = candidate.labeledOptions.find(
          (option) => option.label === aiItem.suggestedLabel,
        )

        if (!suggestedOption) {
          throw new AppError(
            'AI_PROVIDER_ERROR',
            'AI đề xuất đáp án không hợp lệ',
          )
        }

        outcomes.set(candidate.aiQuestionId, {
          status: 'solved',
          suggestedOption,
          explanation: aiItem.explanation,
        })
      }

      return outcomes
    },
  )

  return {
    outcomesByAiId: result,
    quota,
  }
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

  ensureBatchContentLength(questions, 'questionIds')

  const candidates = questions.map((question) => ({
    aiQuestionId: question.id,
    content: question.content,
    labeledOptions: labelQuestionOptions(question.options),
  }))

  const { outcomesByAiId, quota } = await runBatchSolveWithQuota(
    userId,
    candidates,
  )

  const results = questions.map((question) => {
    const outcome = outcomesByAiId.get(question.id)

    if (!outcome) {
      throw new AppError(
        'AI_PROVIDER_ERROR',
        'AI trả thiếu kết quả cho câu hỏi trong nhóm',
      )
    }

    if (outcome.status === 'insufficient_context') {
      return {
        questionId: question.id,
        status: 'insufficient_context' as const,
        suggestedOptionId: null,
        explanation: outcome.explanation,
        matchesSavedAnswer: null,
      }
    }

    return {
      questionId: question.id,
      status: 'solved' as const,
      suggestedOptionId: outcome.suggestedOption.id,
      explanation: outcome.explanation,
      matchesSavedAnswer: outcome.suggestedOption.isCorrect,
    }
  })

  return {
    results,
    quota,
  }
}

async function solveDrafts(userId: number, input: SolveDraftsInput) {
  ensureBatchContentLength(input.drafts, 'drafts')

  const preparedDrafts = input.drafts.map((draft, index) => ({
    draft,
    aiQuestionId: index + 1,
    labeledOptions: labelQuestionOptions(draft.options),
  }))

  // Câu nháp đã đính kèm ảnh được tách riêng để tránh AI chỉ đọc chữ rồi đoán mò đáp án
  const candidates = preparedDrafts
    .filter(({ draft }) => !draft.hasImage)
    .map(({ aiQuestionId, draft, labeledOptions }) => ({
      aiQuestionId,
      content: draft.content,
      labeledOptions,
    }))

  // Nếu mọi câu gửi lên đều có ảnh thì không gọi AI và không trừ lượt
  if (candidates.length === 0) {
    const quota = await aiQuotaService.getQuota(userId)

    return {
      results: preparedDrafts.map(({ draft }) => ({
        draftId: draft.draftId,
        status: 'insufficient_context' as const,
        suggestedOptionIndex: null,
        suggestedLabel: null,
        explanation: DRAFT_IMAGE_UNSUPPORTED_EXPLANATION,
      })),
      quota,
    }
  }

  const { outcomesByAiId, quota } = await runBatchSolveWithQuota(
    userId,
    candidates,
  )

  const results = preparedDrafts.map(({ draft, aiQuestionId }) => {
    if (draft.hasImage) {
      return {
        draftId: draft.draftId,
        status: 'insufficient_context' as const,
        suggestedOptionIndex: null,
        suggestedLabel: null,
        explanation: DRAFT_IMAGE_UNSUPPORTED_EXPLANATION,
      }
    }

    const outcome = outcomesByAiId.get(aiQuestionId)

    if (!outcome) {
      throw new AppError(
        'AI_PROVIDER_ERROR',
        'AI trả thiếu kết quả cho câu hỏi trong nhóm',
      )
    }

    if (outcome.status === 'insufficient_context') {
      return {
        draftId: draft.draftId,
        status: 'insufficient_context' as const,
        suggestedOptionIndex: null,
        suggestedLabel: null,
        explanation: outcome.explanation,
      }
    }

    return {
      draftId: draft.draftId,
      status: 'solved' as const,
      suggestedOptionIndex: outcome.suggestedOption.optionIndex,
      suggestedLabel: outcome.suggestedOption.label,
      explanation: outcome.explanation,
    }
  })

  return {
    results,
    quota,
  }
}

export const aiSolveService = {
  solveQuestion,
  solveBatch,
  solveDrafts,
}
