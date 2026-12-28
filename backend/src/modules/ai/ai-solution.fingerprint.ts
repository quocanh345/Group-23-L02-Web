import { createHash } from 'node:crypto'
import type {
  AiSolutionDetailLevel,
  AiSolutionStatus,
} from '../../generated/prisma/enums.js'

export type QuestionVersionFingerprint = {
  contentHash: string
  optionsHash: string
  imagesHash: string
}

export type FingerprintQuestionInput = {
  id: number
  content: string
  options: readonly {
    id: number
    content: string
    position: number
    isCorrect: boolean
  }[]
  images: readonly {
    id: number
    position: number
  }[]
}

export type SavedAiSolutionRow = {
  questionId: number
  detailLevel: AiSolutionDetailLevel
  status: AiSolutionStatus
  suggestedOptionId: number | null
  suggestedOptionPosition: number | null
  explanation: string
  model: string
  contentHash: string
  optionsHash: string
  imagesHash: string
  updatedAt: Date
}

export type ResolvedAiSolution = {
  questionId: number
  status: AiSolutionStatus
  suggestedOptionId: number | null
  explanation: string
  matchesSavedAnswer: boolean | null
  detailLevel: AiSolutionDetailLevel
  model: string | null
  cached: boolean
  updatedAt: string | null
}

export function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex')
}

function normalizeLineEndingsAndTrim(value: string): string {
  return value.replace(/\r\n/g, '\n').trim()
}

export function computeContentHash(content: string): string {
  return sha256Hex(normalizeLineEndingsAndTrim(content))
}

export function computeOptionsHash(
  options: readonly { position: number; content: string }[],
): string {
  const ordered = [...options]
    .sort((a, b) => a.position - b.position)
    .map((option) => ({
      position: option.position,
      content: normalizeLineEndingsAndTrim(option.content),
    }))

  return sha256Hex(JSON.stringify(ordered))
}

export function computeImagesHash(
  imagePayloads: readonly { position: number; data: Uint8Array }[],
): string {
  if (imagePayloads.length === 0) {
    return sha256Hex('[]')
  }

  const ordered = [...imagePayloads]
    .sort((a, b) => a.position - b.position)
    .map((image) => ({
      position: image.position,
      dataHash: sha256Hex(image.data),
    }))

  return sha256Hex(JSON.stringify(ordered))
}

export function computeQuestionFingerprint(
  question: Pick<FingerprintQuestionInput, 'content' | 'options'>,
  imagePayloads: readonly { position: number; data: Uint8Array }[],
): QuestionVersionFingerprint {
  return {
    contentHash: computeContentHash(question.content),
    optionsHash: computeOptionsHash(question.options),
    imagesHash: computeImagesHash(imagePayloads),
  }
}

export function resolveValidCachedSolution(
  question: FingerprintQuestionInput,
  fingerprint: QuestionVersionFingerprint,
  saved: SavedAiSolutionRow,
): ResolvedAiSolution | null {
  // Chỉ tái sử dụng khi cả nội dung câu hỏi, danh sách/thứ tự phương án và hình ảnh đều khớp tuyệt đối
  if (
    saved.contentHash !== fingerprint.contentHash ||
    saved.optionsHash !== fingerprint.optionsHash ||
    saved.imagesHash !== fingerprint.imagesHash
  ) {
    return null
  }

  if (saved.status === 'insufficient_context') {
    return {
      questionId: question.id,
      status: 'insufficient_context',
      suggestedOptionId: null,
      explanation: saved.explanation,
      matchesSavedAnswer: null,
      detailLevel: saved.detailLevel,
      model: saved.model,
      cached: true,
      updatedAt: saved.updatedAt.toISOString(),
    }
  }

  // Ánh xạ theo position để khi người dùng chỉ sửa isCorrect (làm tạo lại answer_options với ID mới)
  // thì lời giải AI vẫn trỏ đúng phương án hiện tại và tính lại chính xác matchesSavedAnswer
  const matchedOption =
    saved.suggestedOptionPosition !== null
      ? question.options.find(
          (option) => option.position === saved.suggestedOptionPosition,
        )
      : question.options.find((option) => option.id === saved.suggestedOptionId)

  if (!matchedOption) {
    return null
  }

  return {
    questionId: question.id,
    status: 'solved',
    suggestedOptionId: matchedOption.id,
    explanation: saved.explanation,
    matchesSavedAnswer: matchedOption.isCorrect,
    detailLevel: saved.detailLevel,
    model: saved.model,
    cached: true,
    updatedAt: saved.updatedAt.toISOString(),
  }
}
