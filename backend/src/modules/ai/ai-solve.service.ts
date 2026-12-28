import type { AiSolutionDetailLevel } from '../../generated/prisma/enums.js'
import { AppError } from '../../lib/errors.js'
import { questionSetService } from '../question-sets/question-set.service.js'
import { questionService } from '../questions/question.service.js'
import { aiQuotaService, type AiQuota } from './ai-quota.service.js'
import {
  computeQuestionFingerprint,
  resolveValidCachedSolution,
  type FingerprintQuestionInput,
  type QuestionVersionFingerprint,
  type ResolvedAiSolution,
} from './ai-solution.fingerprint.js'
import {
  aiSolutionRepository,
  type UpsertAiSolutionData,
} from './ai-solution.repository.js'
import { buildSolveBatchPrompt } from './ai-solve.prompt.js'
import {
  AI_SOLVE_BATCH_MAX_CHARS,
  calculateBatchContentLength,
  createSolveBatchResponseSchema,
  type GetSavedSolutionsQuery,
  type SolveBatchInput,
  type SolveDraftsInput,
  type SolveQuestionInput,
} from './ai-solve.schema.js'
import { callAiJsonWithMeta } from './ai.service.js'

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

function labelQuestionOptions<T>(options: readonly T[]): LabeledOption<T>[] {
  return options.map((option, index) => ({
    ...option,
    label: String.fromCharCode(65 + index),
    optionIndex: index,
  }))
}

function ensureBatchContentLength(
  questions: { content: string; options: readonly { content: string }[] }[],
  field: string,
) {
  const totalChars = calculateBatchContentLength(
    questions.map((question) => ({
      content: question.content,
      options: [...question.options],
    })),
  )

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

async function callBatchAiSolver<TOption extends { content: string }>(
  candidates: BatchSolveCandidate<TOption>[],
  detailLevel: AiSolutionDetailLevel,
): Promise<{
  outcomesByAiId: Map<number, BatchSolveOutcome<TOption>>
  model: string
}> {
  const allowedLabelsByQuestionId = new Map(
    candidates.map(({ aiQuestionId, labeledOptions }) => [
      aiQuestionId,
      labeledOptions.map((option) => option.label),
    ]),
  )

  // Chỉ gửi định danh số nguyên nội bộ, nội dung câu hỏi và các lựa chọn (không lộ đáp án gốc)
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

  const { data: answer, model } = await callAiJsonWithMeta(
    buildSolveBatchPrompt(detailLevel),
    JSON.stringify(aiInput),
    responseSchema,
  )

  // Dùng Map ánh xạ theo questionId để đảm bảo đúng thứ tự đầu vào kể cả khi AI đảo thứ tự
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
      throw new AppError('AI_PROVIDER_ERROR', 'AI đề xuất đáp án không hợp lệ')
    }

    outcomes.set(candidate.aiQuestionId, {
      status: 'solved',
      suggestedOption,
      explanation: aiItem.explanation,
    })
  }

  return {
    outcomesByAiId: outcomes,
    model,
  }
}

async function buildFingerprintsByQuestionId(
  questions: readonly FingerprintQuestionInput[],
): Promise<Map<number, QuestionVersionFingerprint>> {
  // Chỉ truy vấn dữ liệu nhị phân ảnh đối với những câu thực sự có ảnh đính kèm
  const imageQuestionIds = questions
    .filter((question) => question.images.length > 0)
    .map((question) => question.id)

  const imageRows =
    await aiSolutionRepository.findQuestionImagePayloads(imageQuestionIds)

  const imagesByQuestionId = new Map<
    number,
    { position: number; data: Uint8Array }[]
  >()

  for (const row of imageRows) {
    const list = imagesByQuestionId.get(row.questionId) ?? []
    list.push({ position: row.position, data: row.data })
    imagesByQuestionId.set(row.questionId, list)
  }

  return new Map(
    questions.map((question) => [
      question.id,
      computeQuestionFingerprint(
        question,
        imagesByQuestionId.get(question.id) ?? [],
      ),
    ]),
  )
}

async function solveSavedQuestions(
  userId: number,
  questions: readonly FingerprintQuestionInput[],
  detailLevel: AiSolutionDetailLevel,
): Promise<{
  results: ResolvedAiSolution[]
  cachedCount: number
  generatedCount: number
  quota: AiQuota
}> {
  const questionIds = questions.map((question) => question.id)

  const { result, quota } = await aiQuotaService.runWithOptionalQuotaAndSave(
    userId,
    'solve',
    async () => {
      // Đọc dấu nhận diện và kết quả lưu bên trong khóa userId để hai yêu cầu lặp đồng thời
      // không cùng thấy cache trống rồi gọi AI hai lần
      const fingerprintsById = await buildFingerprintsByQuestionId(questions)
      const savedRows = await aiSolutionRepository.findByQuestions(
        questionIds,
        detailLevel,
      )

      const savedRowByQuestionId = new Map(
        savedRows.map((row) => [row.questionId, row]),
      )

      const cachedById = new Map<number, ResolvedAiSolution>()
      const missingQuestions: FingerprintQuestionInput[] = []

      for (const question of questions) {
        const fingerprint = fingerprintsById.get(question.id)!
        const savedRow = savedRowByQuestionId.get(question.id)

        const validCached = savedRow
          ? resolveValidCachedSolution(question, fingerprint, savedRow)
          : null

        if (validCached) {
          cachedById.set(question.id, validCached)
        } else {
          missingQuestions.push(question)
        }
      }

      if (missingQuestions.length === 0) {
        return {
          shouldCallAi: false,
          cachedResult: {
            results: questions.map((question) => cachedById.get(question.id)!),
            cachedCount: questions.length,
            generatedCount: 0,
          },
        }
      }

      const candidates = missingQuestions.map((question) => {
        const sortedOptions = [...question.options].sort(
          (a, b) => a.position - b.position,
        )

        return {
          aiQuestionId: question.id,
          content: question.content,
          labeledOptions: labelQuestionOptions(sortedOptions),
        }
      })

      return {
        shouldCallAi: true,
        executeAi: () => callBatchAiSolver(candidates, detailLevel),
        save: async (tx, { outcomesByAiId, model }) => {
          const upsertItems: UpsertAiSolutionData[] = missingQuestions.map(
            (question) => {
              const outcome = outcomesByAiId.get(question.id)
              const fingerprint = fingerprintsById.get(question.id)!

              if (!outcome) {
                throw new AppError(
                  'AI_PROVIDER_ERROR',
                  'AI trả thiếu kết quả cho câu hỏi trong nhóm',
                )
              }

              if (outcome.status === 'insufficient_context') {
                return {
                  questionId: question.id,
                  detailLevel,
                  status: 'insufficient_context',
                  suggestedOptionId: null,
                  suggestedOptionPosition: null,
                  explanation: outcome.explanation,
                  model,
                  ...fingerprint,
                }
              }

              return {
                questionId: question.id,
                detailLevel,
                status: 'solved',
                suggestedOptionId: outcome.suggestedOption.id,
                suggestedOptionPosition: outcome.suggestedOption.position,
                explanation: outcome.explanation,
                model,
                ...fingerprint,
              }
            },
          )

          const savedNewRows = await aiSolutionRepository.upsertMany(
            tx,
            upsertItems,
          )
          const savedNewById = new Map(
            savedNewRows.map((row) => [row.questionId, row]),
          )

          const freshlyResolvedById = new Map<number, ResolvedAiSolution>()

          for (const question of missingQuestions) {
            const outcome = outcomesByAiId.get(question.id)!
            const savedRow = savedNewById.get(question.id)!

            if (outcome.status === 'insufficient_context') {
              freshlyResolvedById.set(question.id, {
                questionId: question.id,
                status: 'insufficient_context',
                suggestedOptionId: null,
                explanation: outcome.explanation,
                matchesSavedAnswer: null,
                detailLevel,
                model,
                cached: false,
                updatedAt: savedRow.updatedAt.toISOString(),
              })
            } else {
              freshlyResolvedById.set(question.id, {
                questionId: question.id,
                status: 'solved',
                suggestedOptionId: outcome.suggestedOption.id,
                explanation: outcome.explanation,
                matchesSavedAnswer: outcome.suggestedOption.isCorrect,
                detailLevel,
                model,
                cached: false,
                updatedAt: savedRow.updatedAt.toISOString(),
              })
            }
          }

          const mergedResults = questions.map(
            (question) =>
              cachedById.get(question.id) ??
              freshlyResolvedById.get(question.id)!,
          )

          return {
            results: mergedResults,
            cachedCount: cachedById.size,
            generatedCount: missingQuestions.length,
          }
        },
      }
    },
  )

  return {
    ...result,
    quota,
  }
}

async function solveQuestion(userId: number, input: SolveQuestionInput) {
  // Kiểm tra tồn tại và quyền sở hữu trước
  const question = await questionService.findById(userId, input.questionId)

  const { results, quota } = await solveSavedQuestions(
    userId,
    [question],
    input.detailLevel,
  )

  return {
    ...results[0],
    quota,
  }
}

async function solveBatch(userId: number, input: SolveBatchInput) {
  // Kiểm tra tồn tại và quyền sở hữu với mọi ID trước khi đọc cache, kiểm tra quota hay gọi AI
  const questions = await questionService.findByIds(userId, input.questionIds)

  ensureBatchContentLength(questions, 'questionIds')

  return solveSavedQuestions(userId, questions, input.detailLevel)
}

async function getSavedSolutions(
  userId: number,
  query: GetSavedSolutionsQuery,
): Promise<{ results: ResolvedAiSolution[] }> {
  let questions: FingerprintQuestionInput[]

  if (query.setId !== undefined) {
    // Kiểm tra quyền chủ sở hữu bộ đề (ném 404 nếu đề không tồn tại hoặc của người khác)
    const set = await questionSetService.findById(userId, query.setId)
    questions = set.questions
  } else {
    // Kiểm tra quyền chủ sở hữu với mọi questionId được yêu cầu
    questions = await questionService.findByIds(userId, query.questionIds ?? [])
  }

  if (questions.length === 0) {
    return { results: [] }
  }

  const fingerprintsById = await buildFingerprintsByQuestionId(questions)
  const savedRows = await aiSolutionRepository.findByQuestions(
    questions.map((question) => question.id),
    query.detailLevel,
  )

  const rowsByQuestionId = new Map<number, typeof savedRows>()
  for (const row of savedRows) {
    const list = rowsByQuestionId.get(row.questionId) ?? []
    list.push(row)
    rowsByQuestionId.set(row.questionId, list)
  }

  const results: ResolvedAiSolution[] = []

  for (const question of questions) {
    const fingerprint = fingerprintsById.get(question.id)!
    const candidateRows = rowsByQuestionId.get(question.id) ?? []

    // savedRows đã sắp theo updatedAt giảm dần nên bản hợp lệ đầu tiên chính là bản mới nhất
    for (const row of candidateRows) {
      const valid = resolveValidCachedSolution(question, fingerprint, row)
      if (valid) {
        results.push(valid)
        break
      }
    }
  }

  return { results }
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

  const { result: outcomesByAiId, quota } = await aiQuotaService.runWithQuota(
    userId,
    'solve',
    async () => {
      const { outcomesByAiId: outcomes } = await callBatchAiSolver(
        candidates,
        input.detailLevel,
      )
      return outcomes
    },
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
  getSavedSolutions,
}
