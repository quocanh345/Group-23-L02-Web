import type { Question } from '../api/types'

interface QuestionCardProps {
  question: Question
  onEdit: (question: Question) => void
  onDelete: (question: Question) => void
  /** Câu này đang được xóa: nút xóa đổi chữ thành "Đang xóa..." */
  deleting?: boolean
  /** Có câu khác đang được xóa: tạm khóa nút xóa nhưng giữ nguyên chữ */
  deleteDisabled?: boolean
}

const difficultyLabels = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
}

export default function QuestionCard({
  question,
  onEdit,
  onDelete,
  deleting = false,
  deleteDisabled = false,
}: QuestionCardProps) {
  return (
    <article className="question-card">
      <div className="question-card-header">
        <div>
          <h3>{question.content}</h3>

          <div className="question-tags">
            <span>{difficultyLabels[question.difficulty]}</span>
            <span>{question.source === 'manual' ? 'Nhập thủ công' : 'AI'}</span>
            {question.topic && <span>{question.topic}</span>}
          </div>
        </div>
      </div>

      <div className="question-options">
        {[...question.options]
          .sort((a, b) => a.position - b.position)
          .map((option, index) => (
            <div
              key={option.id}
              className={
                option.isCorrect
                  ? 'question-option question-option-correct'
                  : 'question-option'
              }
            >
              <strong>{String.fromCharCode(65 + index)}.</strong>
              <span>{option.content}</span>
              {option.isCorrect && (
                <span className="correct-label">✓ Đáp án đúng</span>
              )}
            </div>
          ))}
      </div>

      {question.explanation && (
        <p className="question-explanation">
          <strong>Giải thích:</strong> {question.explanation}
        </p>
      )}

      <div className="question-card-actions">
        <button type="button" onClick={() => onEdit(question)}>
          Sửa câu hỏi
        </button>

        <button
          type="button"
          className="question-delete-button"
          onClick={() => onDelete(question)}
          disabled={deleting || deleteDisabled}
        >
          {deleting ? 'Đang xóa...' : 'Xóa câu hỏi'}
        </button>
      </div>
    </article>
  )
}
