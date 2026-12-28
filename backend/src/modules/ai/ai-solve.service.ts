import type { AiSolutionDetailLevel } from '../../generated/prisma/enums.js'
import { AppError } from '../../lib/errors.js'
import {
  isValidWebpBytes,
  normalizeQuestionImage,
  toWebpDataUrl,
} from '../../lib/question-image.js'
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
import {
  buildSolveBatchPrompt,
  buildSolveVisionBatchPrompt,
} from './ai-solve.prompt.js'
import {
  AI_SOLVE_BATCH_MAX_CHARS,
  AI_VISION_MAX_IMAGES_PER_QUESTION,
  AI_VISION_MAX_IMAGES_PER_REQUEST,
  AI_VISION_MAX_TOTAL_IMAGE_BYTES,
  calculateBatchContentLength,
  createSolveBatchResponseSchema,
  type GetSavedSolutionsQuery,
  type SolveBatchInput,
  type SolveDraftsInput,
  type SolveQuestionInput,
} from './ai-solve.schema.js'
import {
  callAiJsonWithMeta,
  getVisionMaxImagesPerCall,
  hasVisionProvider,
  type AiMessageContentPart,
} from './ai.service.js'

const VISION_UNSUPPORTED_EXPLANATION =
  'Model AI hiện tại chỉ hỗ trợ văn bản, chưa hỗ trợ đọc hình minh họa. Vui lòng kiểm tra thủ công hoặc cấu hình model hỗ trợ Vision.'

const IMAGE_MISSING_EXPLANATION =
  'Câu hỏi có đánh dấu hình minh họa nhưng dữ liệu ảnh bị thiếu hoặc không đọc được. Vui lòng kiểm tra và cập nhật lại ảnh.'

const VISION_CALL_FAILED_EXPLANATION =
  'Không thể phân tích hình minh họa bằng AI ở lần gọi này. Kết quả các câu chỉ có văn bản đã được giữ lại; vui lòng thử lại hoặc kiểm tra thủ công câu có ảnh.'

type LabeledOption<T> = T & {
  label: string
  optionIndex: number
}

type StoredQuestionImagePayload = {
  position: number
  data: Uint8Array
}

type VisionImageInput = {
  position: number
  dataUrl: string
  byteLength: number
}

type BatchSolveCandidate<TOption extends { content: string }> = {
  aiQuestionId: number
  content: string
  labeledOptions: LabeledOption<TOption>[]
}

type VisionBatchSolveCandidate<TOption extends { content: string }> =
  BatchSolveCandidate<TOption> & {
    images: VisionImageInput[]
  }

type BatchSolveOutcome<TOption extends { content: string }> =
  | {
      status: 'solved'
      suggestedOption: LabeledOption<TOption>
      explanation: string
      model: string
    }
  | {
      status: 'insufficient_context'
      suggestedOption: null
      explanation: string
      model: string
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

function ensureVisionImageLimits(
  totalImages: number,
  totalBytes: number,
  field: string,
) {
  if (totalImages > AI_VISION_MAX_IMAGES_PER_REQUEST) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Mỗi nhóm giải AI chỉ hỗ trợ tối đa ${AI_VISION_MAX_IMAGES_PER_REQUEST} hình minh họa`,
      [
        {
          field,
          message: `Tổng số ảnh trong một lần gọi AI không được vượt quá ${AI_VISION_MAX_IMAGES_PER_REQUEST} ảnh. Hãy chia nhỏ nhóm câu hỏi có ảnh.`,
        },
      ],
    )
  }

  if (totalBytes > AI_VISION_MAX_TOTAL_IMAGE_BYTES) {
    const limitMb = Math.round(AI_VISION_MAX_TOTAL_IMAGE_BYTES / (1024 * 1024))
    throw new AppError(
      'VALIDATION_ERROR',
      `Tổng dung lượng hình minh họa vượt quá giới hạn ${limitMb} MB`,
      [
        {
          field,
          message: `Tổng dung lượng ảnh gửi AI không được vượt quá ${limitMb} MB. Hãy chia nhỏ nhóm câu hỏi có ảnh.`,
        },
      ],
    )
  }
}

function mapAiResultsToOutcomes<TOption extends { content: string }>(
  candidates: readonly BatchSolveCandidate<TOption>[],
  results: readonly {
    questionId: number
    status: 'solved' | 'insufficient_context'
    suggestedLabel: string | null
    explanation: string
  }[],
  model: string,
): Map<number, BatchSolveOutcome<TOption>> {
  const aiResultByQuestionId = new Map(
    results.map((item) => [item.questionId, item]),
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
        model,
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
      model,
    })
  }

  return outcomes
}

async function callBatchAiSolver<TOption extends { content: string }>(
  candidates: readonly BatchSolveCandidate<TOption>[],
  detailLevel: AiSolutionDetailLevel,
): Promise<Map<number, BatchSolveOutcome<TOption>>> {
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

  return mapAiResultsToOutcomes(candidates, answer.results, model)
}

function chunkVisionCandidates<TOption extends { content: string }>(
  candidates: readonly VisionBatchSolveCandidate<TOption>[],
  maxImagesPerCall: number,
): VisionBatchSolveCandidate<TOption>[][] {
  const chunks: VisionBatchSolveCandidate<TOption>[][] = []
  let currentChunk: VisionBatchSolveCandidate<TOption>[] = []
  let currentImages = 0

  for (const candidate of candidates) {
    const count = candidate.images.length
    if (currentChunk.length > 0 && currentImages + count > maxImagesPerCall) {
      chunks.push(currentChunk)
      currentChunk = []
      currentImages = 0
    }

    currentChunk.push(candidate)
    currentImages += count
  }

  if (currentChunk.length > 0) {
    chunks.push(currentChunk)
  }

  return chunks
}

async function callVisionBatchAiSolver<TOption extends { content: string }>(
  candidates: readonly VisionBatchSolveCandidate<TOption>[],
  detailLevel: AiSolutionDetailLevel,
): Promise<Map<number, BatchSolveOutcome<TOption>>> {
  const maxImagesPerCall = Math.max(
    AI_VISION_MAX_IMAGES_PER_QUESTION,
    getVisionMaxImagesPerCall(),
  )
  const chunks = chunkVisionCandidates(candidates, maxImagesPerCall)
  const allOutcomes = new Map<number, BatchSolveOutcome<TOption>>()

  for (const chunk of chunks) {
    const allowedLabelsByQuestionId = new Map(
      chunk.map(({ aiQuestionId, labeledOptions }) => [
        aiQuestionId,
        labeledOptions.map((option) => option.label),
      ]),
    )

    const aiInput = {
      questions: chunk.map(
        ({ aiQuestionId, content, labeledOptions, images }) => ({
          questionId: aiQuestionId,
          content,
          imageCount: images.length,
          options: labeledOptions.map(({ label, content: optionContent }) => ({
            label,
            content: optionContent,
          })),
        }),
      ),
    }

    const contentParts: AiMessageContentPart[] = [
      {
        type: 'text',
        text: JSON.stringify(aiInput),
      },
    ]

    for (const candidate of chunk) {
      for (const image of candidate.images) {
        contentParts.push({
          type: 'text',
          text: `Hình minh họa số ${image.position} của câu hỏi questionId=${candidate.aiQuestionId}:`,
        })
        contentParts.push({
          type: 'image_url',
          image_url: {
            url: image.dataUrl,
          },
        })
      }
    }

    const responseSchema = createSolveBatchResponseSchema(
      allowedLabelsByQuestionId,
    )

    const { data: answer, model } = await callAiJsonWithMeta(
      buildSolveVisionBatchPrompt(detailLevel),
      contentParts,
      responseSchema,
      { requireVision: true },
    )

    const chunkOutcomes = mapAiResultsToOutcomes(chunk, answer.results, model)
    for (const [aiId, outcome] of chunkOutcomes.entries()) {
      allOutcomes.set(aiId, outcome)
    }
  }

  return allOutcomes
}

async function executeSeparatedGroups<TOption extends { content: string }>(
  textCandidates: readonly BatchSolveCandidate<TOption>[],
  visionCandidates: readonly VisionBatchSolveCandidate<TOption>[],
  detailLevel: AiSolutionDetailLevel,
): Promise<{
  outcomesByAiId: Map<number, BatchSolveOutcome<TOption>>
  failedVisionAiIds: Set<number>
}> {
  const outcomesByAiId = new Map<number, BatchSolveOutcome<TOption>>()
  const failedVisionAiIds = new Set<number>()

  if (textCandidates.length > 0 && visionCandidates.length > 0) {
    const [textSettled, visionSettled] = await Promise.allSettled([
      callBatchAiSolver(textCandidates, detailLevel),
      callVisionBatchAiSolver(visionCandidates, detailLevel),
    ])

    if (textSettled.status === 'rejected') {
      throw textSettled.reason
    }

    for (const [aiId, outcome] of textSettled.value.entries()) {
      outcomesByAiId.set(aiId, outcome)
    }

    if (visionSettled.status === 'fulfilled') {
      for (const [aiId, outcome] of visionSettled.value.entries()) {
        outcomesByAiId.set(aiId, outcome)
      }
    } else {
      // Nhóm văn bản đã thành công: giữ kết quả câu chữ và đánh dấu riêng câu có ảnh cần kiểm tra
      for (const candidate of visionCandidates) {
        failedVisionAiIds.add(candidate.aiQuestionId)
      }
    }

    return { outcomesByAiId, failedVisionAiIds }
  }

  if (textCandidates.length > 0) {
    const textOutcomes = await callBatchAiSolver(textCandidates, detailLevel)
    for (const [aiId, outcome] of textOutcomes.entries()) {
      outcomesByAiId.set(aiId, outcome)
    }
    return { outcomesByAiId, failedVisionAiIds }
  }

  const visionOutcomes = await callVisionBatchAiSolver(
    visionCandidates,
    detailLevel,
  )
  for (const [aiId, outcome] of visionOutcomes.entries()) {
    outcomesByAiId.set(aiId, outcome)
  }

  return { outcomesByAiId, failedVisionAiIds }
}

async function loadImagesAndFingerprints(
  questions: readonly FingerprintQuestionInput[],
): Promise<{
  imagesByQuestionId: Map<number, StoredQuestionImagePayload[]>
  fingerprintsById: Map<number, QuestionVersionFingerprint>
}> {
  // Chỉ truy vấn dữ liệu nhị phân ảnh đối với những câu thực sự có ảnh đính kèm
  const imageQuestionIds = questions
    .filter((question) => question.images.length > 0)
    .map((question) => question.id)

  const imageRows =
    await aiSolutionRepository.findQuestionImagePayloads(imageQuestionIds)

  const imagesByQuestionId = new Map<number, StoredQuestionImagePayload[]>()

  for (const row of imageRows) {
    const list = imagesByQuestionId.get(row.questionId) ?? []
    list.push({ position: row.position, data: row.data })
    imagesByQuestionId.set(row.questionId, list)
  }

  const fingerprintsById = new Map(
    questions.map((question) => [
      question.id,
      computeQuestionFingerprint(
        question,
        imagesByQuestionId.get(question.id) ?? [],
      ),
    ]),
  )

  return {
    imagesByQuestionId,
    fingerprintsById,
  }
}

function buildReviewFallbackSolution(
  questionId: number,
  detailLevel: AiSolutionDetailLevel,
  explanation: string,
): ResolvedAiSolution {
  return {
    questionId,
    status: 'insufficient_context',
    suggestedOptionId: null,
    explanation,
    matchesSavedAnswer: null,
    detailLevel,
    model: null,
    cached: false,
    updatedAt: null,
  }
}

async function solveSavedQuestions(
  userId: number,
  questions: readonly FingerprintQuestionInput[],
  detailLevel: AiSolutionDetailLevel,
  validationField: string,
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
      // Đọc ảnh, dấu nhận diện và cache bên trong khóa userId để tránh gọi AI lặp đồng thời
      const { imagesByQuestionId, fingerprintsById } =
        await loadImagesAndFingerprints(questions)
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

      type SavedOption = FingerprintQuestionInput['options'][number]

      const textCandidates: BatchSolveCandidate<SavedOption>[] = []
      const readyVisionCandidates: VisionBatchSolveCandidate<SavedOption>[] = []
      const reviewFallbackById = new Map<number, ResolvedAiSolution>()

      let totalVisionImages = 0
      let totalVisionBytes = 0

      for (const question of missingQuestions) {
        const sortedOptions = [...question.options].sort(
          (a, b) => a.position - b.position,
        )
        const baseCandidate: BatchSolveCandidate<SavedOption> = {
          aiQuestionId: question.id,
          content: question.content,
          labeledOptions: labelQuestionOptions(sortedOptions),
        }

        if (question.images.length === 0) {
          textCandidates.push(baseCandidate)
          continue
        }

        if (question.images.length > AI_VISION_MAX_IMAGES_PER_QUESTION) {
          throw new AppError(
            'VALIDATION_ERROR',
            `Mỗi câu hỏi chỉ hỗ trợ tối đa ${AI_VISION_MAX_IMAGES_PER_QUESTION} hình minh họa khi giải bằng AI`,
            [
              {
                field: validationField,
                message: `Câu hỏi #${question.id} vượt quá ${AI_VISION_MAX_IMAGES_PER_QUESTION} hình minh họa`,
              },
            ],
          )
        }

        const payloads = imagesByQuestionId.get(question.id) ?? []
        const hasValidImages =
          payloads.length === question.images.length &&
          payloads.every((payload) => isValidWebpBytes(payload.data))

        if (!hasValidImages) {
          reviewFallbackById.set(
            question.id,
            buildReviewFallbackSolution(
              question.id,
              detailLevel,
              IMAGE_MISSING_EXPLANATION,
            ),
          )
          continue
        }

        const visionImages: VisionImageInput[] = payloads.map(
          (payload, index) => ({
            position: index + 1,
            dataUrl: toWebpDataUrl(payload.data),
            byteLength: payload.data.byteLength,
          }),
        )

        totalVisionImages += visionImages.length
        totalVisionBytes += visionImages.reduce(
          (sum, image) => sum + image.byteLength,
          0,
        )

        readyVisionCandidates.push({
          ...baseCandidate,
          images: visionImages,
        })
      }

      // Kiểm tra giới hạn ảnh trước khi kiểm tra khả năng model, quota và gọi AI
      if (readyVisionCandidates.length > 0) {
        ensureVisionImageLimits(
          totalVisionImages,
          totalVisionBytes,
          validationField,
        )
      }

      let visionCandidatesToCall = readyVisionCandidates

      // Kiểm tra khả năng Vision của model trước khi trừ quota hay gọi AI
      if (visionCandidatesToCall.length > 0 && !hasVisionProvider()) {
        for (const candidate of visionCandidatesToCall) {
          reviewFallbackById.set(
            candidate.aiQuestionId,
            buildReviewFallbackSolution(
              candidate.aiQuestionId,
              detailLevel,
              VISION_UNSUPPORTED_EXPLANATION,
            ),
          )
        }
        visionCandidatesToCall = []
      }

      // Không còn nhóm nào cần gọi AI (ví dụ: chỉ có câu thiếu ảnh hoặc model chỉ hỗ trợ văn bản)
      if (textCandidates.length === 0 && visionCandidatesToCall.length === 0) {
        return {
          shouldCallAi: false,
          cachedResult: {
            results: questions.map(
              (question) =>
                cachedById.get(question.id) ??
                reviewFallbackById.get(question.id)!,
            ),
            cachedCount: cachedById.size,
            generatedCount: 0,
          },
        }
      }

      return {
        shouldCallAi: true,
        executeAi: () =>
          executeSeparatedGroups(
            textCandidates,
            visionCandidatesToCall,
            detailLevel,
          ),
        save: async (tx, { outcomesByAiId, failedVisionAiIds }) => {
          const solvedQuestions = missingQuestions.filter((question) =>
            outcomesByAiId.has(question.id),
          )

          const upsertItems: UpsertAiSolutionData[] = solvedQuestions.map(
            (question) => {
              const outcome = outcomesByAiId.get(question.id)!
              const fingerprint = fingerprintsById.get(question.id)!

              if (outcome.status === 'insufficient_context') {
                return {
                  questionId: question.id,
                  detailLevel,
                  status: 'insufficient_context',
                  suggestedOptionId: null,
                  suggestedOptionPosition: null,
                  explanation: outcome.explanation,
                  model: outcome.model,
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
                model: outcome.model,
                ...fingerprint,
              }
            },
          )

          const savedNewRows =
            upsertItems.length > 0
              ? await aiSolutionRepository.upsertMany(tx, upsertItems)
              : []
          const savedNewById = new Map(
            savedNewRows.map((row) => [row.questionId, row]),
          )

          const freshlyResolvedById = new Map<number, ResolvedAiSolution>()

          for (const question of solvedQuestions) {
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
                model: outcome.model,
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
                model: outcome.model,
                cached: false,
                updatedAt: savedRow.updatedAt.toISOString(),
              })
            }
          }

          for (const failedId of failedVisionAiIds) {
            reviewFallbackById.set(
              failedId,
              buildReviewFallbackSolution(
                failedId,
                detailLevel,
                VISION_CALL_FAILED_EXPLANATION,
              ),
            )
          }

          const mergedResults = questions.map(
            (question) =>
              cachedById.get(question.id) ??
              freshlyResolvedById.get(question.id) ??
              reviewFallbackById.get(question.id)!,
          )

          return {
            results: mergedResults,
            cachedCount: cachedById.size,
            generatedCount: solvedQuestions.length,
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
    'questionId',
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

  return solveSavedQuestions(
    userId,
    questions,
    input.detailLevel,
    'questionIds',
  )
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

  const { fingerprintsById } = await loadImagesAndFingerprints(questions)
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

  type DraftOption = SolveDraftsInput['drafts'][number]['options'][number]

  const preparedDrafts = input.drafts.map((draft, index) => ({
    draft,
    aiQuestionId: index + 1,
    labeledOptions: labelQuestionOptions(draft.options),
  }))

  const textCandidates: BatchSolveCandidate<DraftOption>[] = []
  const readyVisionCandidates: VisionBatchSolveCandidate<DraftOption>[] = []
  const fallbackExplanationByAiId = new Map<number, string>()

  let totalVisionImages = 0
  let totalVisionBytes = 0

  for (const { draft, aiQuestionId, labeledOptions } of preparedDrafts) {
    const baseCandidate: BatchSolveCandidate<DraftOption> = {
      aiQuestionId,
      content: draft.content,
      labeledOptions,
    }

    if (draft.images.length > 0) {
      const normalizedImages: VisionImageInput[] = []

      for (const [imageIndex, dataUrl] of draft.images.entries()) {
        try {
          const bytes = await normalizeQuestionImage(dataUrl)
          normalizedImages.push({
            position: imageIndex + 1,
            dataUrl: toWebpDataUrl(bytes),
            byteLength: bytes.byteLength,
          })
          totalVisionImages += 1
          totalVisionBytes += bytes.byteLength
        } catch (error) {
          if (error instanceof AppError) {
            throw new AppError(
              'VALIDATION_ERROR',
              `Câu nháp "${draft.draftId}": ${error.message}`,
              [{ field: 'drafts', message: error.message }],
            )
          }
          throw error
        }
      }

      readyVisionCandidates.push({
        ...baseCandidate,
        images: normalizedImages,
      })
      continue
    }

    if (draft.hasImage) {
      // Câu nháp có đánh dấu chứa ảnh nhưng không gửi dữ liệu ảnh đính kèm
      fallbackExplanationByAiId.set(aiQuestionId, IMAGE_MISSING_EXPLANATION)
      continue
    }

    textCandidates.push(baseCandidate)
  }

  if (readyVisionCandidates.length > 0) {
    ensureVisionImageLimits(totalVisionImages, totalVisionBytes, 'drafts')
  }

  let visionCandidatesToCall = readyVisionCandidates

  if (visionCandidatesToCall.length > 0 && !hasVisionProvider()) {
    for (const candidate of visionCandidatesToCall) {
      fallbackExplanationByAiId.set(
        candidate.aiQuestionId,
        VISION_UNSUPPORTED_EXPLANATION,
      )
    }
    visionCandidatesToCall = []
  }

  // Nếu không có nhóm nào cần gọi AI thì không kiểm tra hết lượt và không trừ lượt
  if (textCandidates.length === 0 && visionCandidatesToCall.length === 0) {
    const quota = await aiQuotaService.getQuota(userId)

    return {
      results: preparedDrafts.map(({ draft, aiQuestionId }) => ({
        draftId: draft.draftId,
        status: 'insufficient_context' as const,
        suggestedOptionIndex: null,
        suggestedLabel: null,
        explanation:
          fallbackExplanationByAiId.get(aiQuestionId) ??
          IMAGE_MISSING_EXPLANATION,
      })),
      quota,
    }
  }

  const {
    result: { outcomesByAiId, failedVisionAiIds },
    quota,
  } = await aiQuotaService.runWithQuota(userId, 'solve', () =>
    executeSeparatedGroups(
      textCandidates,
      visionCandidatesToCall,
      input.detailLevel,
    ),
  )

  const results = preparedDrafts.map(({ draft, aiQuestionId }) => {
    const fallbackExplanation = fallbackExplanationByAiId.get(aiQuestionId)
    if (fallbackExplanation) {
      return {
        draftId: draft.draftId,
        status: 'insufficient_context' as const,
        suggestedOptionIndex: null,
        suggestedLabel: null,
        explanation: fallbackExplanation,
      }
    }

    if (failedVisionAiIds.has(aiQuestionId)) {
      return {
        draftId: draft.draftId,
        status: 'insufficient_context' as const,
        suggestedOptionIndex: null,
        suggestedLabel: null,
        explanation: VISION_CALL_FAILED_EXPLANATION,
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
