import type { QuestionDraft } from './questionDraft'

export function draftSignature(draft: QuestionDraft): string {
  return JSON.stringify({
    content: draft.question.content,
    options: draft.question.options.map((item) => item.content),
    hasImage: draft.images.length > 0,
  })
}
