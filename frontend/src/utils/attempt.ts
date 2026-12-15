import type { AttemptQuestion } from '../api/types'

// Vị trí (trong danh sách câu đã sắp theo position) của câu chưa trả lời đầu tiên.
// Dùng khi mở lại một lượt đang làm dở. Đã trả lời hết thì trả 0 (câu 1).
export function firstUnansweredIndex(questions: AttemptQuestion[]): number {
  const index = [...questions]
    .sort((a, b) => a.position - b.position)
    .findIndex((question) => question.selectedOptionId === null)

  return index === -1 ? 0 : index
}
