import type { QuestionInput } from '../api/types'
import type { ParseQuestionsResult } from '../api/questions'
import type { PdfPageResult, PdfSourceLine } from './pdf/pdf.types'

export interface QuestionDraft {
  id: string
  question: QuestionInput
  images: string[]
  suggestedImages: string[]
  warnings: string[]
  sourceLines: PdfSourceLine[]
  sourceExcerpt?: string
}

export type DraftFilter =
  'all' | 'missing-answer' | 'warning' | 'image' | 'invalid'

export const MAX_IMAGES_PER_QUESTION = 3

// Giống giới hạn tổng dung lượng ảnh của backend (backend/src/lib/question-image.ts).
export const MAX_TOTAL_IMAGE_BYTES = 8 * 1024 * 1024

const WEBP_PREFIX = 'data:image/webp;base64,'

export function createQuestionDrafts(
  result: ParseQuestionsResult,
  sourceLines: PdfSourceLine[] = [],
  pages: PdfPageResult[] = [],
): QuestionDraft[] {
  const warningMap = new Map<number, string[]>()

  for (const warning of result.warnings) {
    const messages = warningMap.get(warning.index) ?? []

    messages.push(warning.message)

    warningMap.set(warning.index, messages)
  }

  const lowConfidenceByPage = new Map<number, number | undefined>()

  for (const page of pages) {
    if (page.lowConfidence) {
      lowConfidenceByPage.set(page.page, page.ocrConfidence)
    }
  }

  return result.questions.map((question, index) => {
    const range = result.sourceRanges?.[index]

    const validRange =
      range &&
      Number.isInteger(range.startLine) &&
      Number.isInteger(range.endLine) &&
      range.startLine >= 1 &&
      range.endLine >= range.startLine &&
      range.endLine <= sourceLines.length

    const draftLines = validRange
      ? sourceLines.slice(range.startLine - 1, range.endLine)
      : []

    const warnings = [...(warningMap.get(index) ?? [])]

    const touchedLowPages = [
      ...new Set(
        draftLines
          .map((line) => line.page)
          .filter((pageNum) => lowConfidenceByPage.has(pageNum)),
      ),
    ].sort((a, b) => a - b)

    if (touchedLowPages.length > 0) {
      const pageSummary = touchedLowPages
        .map((pageNum) => {
          const conf = lowConfidenceByPage.get(pageNum)
          return typeof conf === 'number'
            ? `trang ${pageNum} (${conf}%)`
            : `trang ${pageNum}`
        })
        .join(', ')

      warnings.push(
        `Nhận dạng OCR ở ${pageSummary} có độ tin cậy thấp. Nên mở "Trang gốc và ảnh" để đối chiếu lại chữ và dấu tiếng Việt.`,
      )
    }

    return {
      id: crypto.randomUUID(),
      question,
      images: [],
      suggestedImages: [],
      warnings,
      sourceLines: draftLines,
    }
  })
}

export function countCorrectAnswers(question: QuestionInput): number {
  return question.options.filter((option) => option.isCorrect).length
}

export function getDraftErrors(draft: QuestionDraft): string[] {
  const errors: string[] = []
  const { question, images } = draft

  if (!question.content.trim()) {
    errors.push('Chưa có nội dung câu hỏi.')
  } else if (question.content.trim().length > 5000) {
    errors.push('Nội dung câu hỏi vượt quá 5.000 ký tự.')
  }

  if ((question.topic?.trim().length ?? 0) > 100) {
    errors.push('Chủ đề vượt quá 100 ký tự.')
  }

  if ((question.explanation?.length ?? 0) > 5000) {
    errors.push('Giải thích vượt quá 5.000 ký tự.')
  }

  if (question.options.length < 2 || question.options.length > 6) {
    errors.push('Câu hỏi phải có từ 2 đến 6 phương án.')
  }

  question.options.forEach((option, index) => {
    const label = String.fromCharCode(65 + index)

    if (!option.content.trim()) {
      errors.push(`Phương án ${label} chưa có nội dung.`)
    } else if (option.content.trim().length > 1000) {
      errors.push(`Phương án ${label} vượt quá 1.000 ký tự.`)
    }
  })

  const correctCount = countCorrectAnswers(question)

  if (correctCount === 0) {
    errors.push('Chưa chọn đáp án đúng.')
  } else if (correctCount > 1) {
    errors.push('Chỉ được chọn một đáp án đúng.')
  }

  if (images.length > MAX_IMAGES_PER_QUESTION) {
    errors.push(
      `Mỗi câu hỏi chỉ được có tối đa ${MAX_IMAGES_PER_QUESTION} ảnh.`,
    )
  }

  if (
    images.some(
      (image) =>
        !image.startsWith(WEBP_PREFIX) || image.length <= WEBP_PREFIX.length,
    )
  ) {
    errors.push('Ảnh minh họa phải có định dạng WebP hợp lệ.')
  }

  return errors
}

export function matchesDraftFilter(
  draft: QuestionDraft,
  filter: DraftFilter,
): boolean {
  switch (filter) {
    case 'missing-answer':
      return countCorrectAnswers(draft.question) === 0

    case 'warning':
      return draft.warnings.length > 0

    case 'image':
      return draft.images.length > 0 || draft.suggestedImages.length > 0

    case 'invalid':
      return getDraftErrors(draft).length > 0

    case 'all':
      return true
  }
}

export function updateDraftQuestion(
  drafts: QuestionDraft[],
  id: string,
  question: QuestionInput,
): QuestionDraft[] {
  return drafts.map((draft) =>
    draft.id === id ? { ...draft, question } : draft,
  )
}

export function updateDraftImages(
  drafts: QuestionDraft[],
  id: string,
  images: string[],
): QuestionDraft[] {
  return drafts.map((draft) =>
    draft.id === id ? { ...draft, images, suggestedImages: [] } : draft,
  )
}

export function applySuggestedDraftImages(
  drafts: QuestionDraft[],
  suggestedById: ReadonlyMap<string, string[]>,
): QuestionDraft[] {
  return drafts.map((draft) => {
    // Không ghi đè nếu người dùng đã tự cắt/xác nhận ảnh cho câu này trong lúc đang quét
    if (draft.images.length > 0) return draft

    const found = suggestedById.get(draft.id)
    if (!found || found.length === 0) return draft

    return {
      ...draft,
      suggestedImages: found.slice(0, MAX_IMAGES_PER_QUESTION),
    }
  })
}

export function confirmDraftSuggestedImages(
  drafts: QuestionDraft[],
  id: string,
): QuestionDraft[] {
  return drafts.map((draft) => {
    if (draft.id !== id || draft.suggestedImages.length === 0) return draft

    return {
      ...draft,
      images: [...draft.images, ...draft.suggestedImages].slice(
        0,
        MAX_IMAGES_PER_QUESTION,
      ),
      suggestedImages: [],
    }
  })
}

export function dismissDraftSuggestedImages(
  drafts: QuestionDraft[],
  id: string,
): QuestionDraft[] {
  return drafts.map((draft) =>
    draft.id === id ? { ...draft, suggestedImages: [] } : draft,
  )
}

export function confirmAllSuggestedImages(
  drafts: QuestionDraft[],
): QuestionDraft[] {
  return drafts.map((draft) => {
    if (draft.suggestedImages.length === 0) return draft

    return {
      ...draft,
      images: [...draft.images, ...draft.suggestedImages].slice(
        0,
        MAX_IMAGES_PER_QUESTION,
      ),
      suggestedImages: [],
    }
  })
}

export function dismissAllSuggestedImages(
  drafts: QuestionDraft[],
): QuestionDraft[] {
  return drafts.map((draft) =>
    draft.suggestedImages.length > 0
      ? { ...draft, suggestedImages: [] }
      : draft,
  )
}

export function countSuggestedImages(drafts: QuestionDraft[]): number {
  return drafts.reduce(
    (total, draft) => total + draft.suggestedImages.length,
    0,
  )
}

export function countDraftImages(drafts: QuestionDraft[]): number {
  return drafts.reduce((total, draft) => total + draft.images.length, 0)
}

/** Số byte thật của ảnh trong data URL base64. */
export function getImageBytes(dataUrl: string): number {
  const encoded = dataUrl.slice(dataUrl.indexOf(',') + 1)
  const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0

  return Math.floor((encoded.length * 3) / 4) - padding
}

export function getTotalImageBytes(drafts: QuestionDraft[]): number {
  return drafts.reduce(
    (total, draft) =>
      total +
      draft.images.reduce((sum, image) => sum + getImageBytes(image), 0),
    0,
  )
}

export function removeQuestionDraft(
  drafts: QuestionDraft[],
  id: string,
): QuestionDraft[] {
  return drafts.filter((draft) => draft.id !== id)
}

export function toImportQuestion(draft: QuestionDraft) {
  return {
    ...draft.question,
    ...(draft.images.length > 0 ? { images: draft.images } : {}),
  }
}
