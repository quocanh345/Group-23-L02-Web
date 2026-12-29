import { useConfirmation } from '../hooks/useConfirmation'
import { useState } from 'react'
import type { QuestionInput } from '../api/types'
import type { QuestionDraft, DraftFilter } from '../lib/questionDraft'
import {
  getDraftErrors,
  matchesDraftFilter,
  MAX_IMAGES_PER_QUESTION,
} from '../lib/questionDraft'
import QuestionForm from './QuestionForm'
import './QuestionDraftReview.css'

interface QuestionDraftReviewProps {
  subjectId: number
  drafts: QuestionDraft[]
  editingId: string | null
  disabled: boolean
  onEdit: (id: string | null) => void
  onUpdate: (id: string, question: QuestionInput) => void
  onDelete: (id: string) => void
  /** Có khi bản nháp được tạo từ PDF: mở trang gốc để đối chiếu và cắt ảnh. */
  onOpenSource?: (id: string) => void
  onConfirmSuggestedImages?: (id: string) => void
  onDismissSuggestedImages?: (id: string) => void
}

const filters: {
  value: DraftFilter
  label: string
}[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'missing-answer', label: 'Thiếu đáp án' },
  { value: 'warning', label: 'Có cảnh báo' },
  { value: 'image', label: 'Có ảnh' },
  { value: 'invalid', label: 'Chưa hợp lệ' },
]

export default function QuestionDraftReview({
  subjectId,
  drafts,
  editingId,
  disabled,
  onEdit,
  onUpdate,
  onDelete,
  onOpenSource,
  onConfirmSuggestedImages,
  onDismissSuggestedImages,
}: QuestionDraftReviewProps) {
  const [filter, setFilter] = useState<DraftFilter>('all')

  const { ask, confirmation } = useConfirmation()
  const rows = drafts.map((draft, index) => ({
    draft,
    number: index + 1,
    errors: getDraftErrors(draft),
  }))

  const invalidRows = rows.filter((row) => row.errors.length > 0)

  const visibleRows = rows.filter(({ draft }) =>
    matchesDraftFilter(draft, filter),
  )

  const validCount = drafts.length - invalidRows.length

  return (
    <section className="draft-review">
      {confirmation}
      <div className="draft-review-header">
        <h3>Kiểm tra câu hỏi</h3>

        <p aria-live="polite">
          {drafts.length} câu hỏi · {validCount} hợp lệ · {invalidRows.length}{' '}
          cần chỉnh sửa
        </p>
      </div>

      <div
        className="draft-review-filters"
        role="group"
        aria-label="Lọc câu hỏi"
      >
        {filters.map((item) => {
          const count = drafts.filter((draft) =>
            matchesDraftFilter(draft, item.value),
          ).length

          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={filter === item.value}
              disabled={disabled || editingId !== null}
              onClick={() => setFilter(item.value)}
            >
              {item.label} ({count})
            </button>
          )
        })}
      </div>

      {drafts.length > 100 && (
        <p className="status-error" role="alert">
          Đề có {drafts.length} câu. Hãy xóa ít nhất {drafts.length - 100} câu
          để lưu.
        </p>
      )}

      {invalidRows.length > 0 && (
        <div className="draft-review-blockers" role="alert">
          <strong>Chưa thể lưu đề</strong>

          <p>
            Cần kiểm tra câu {invalidRows.map((row) => row.number).join(', ')}.
          </p>

          <button
            type="button"
            disabled={disabled || editingId !== null}
            onClick={() => setFilter('invalid')}
          >
            Xem các câu chưa hợp lệ
          </button>
        </div>
      )}

      {visibleRows.length === 0 && (
        <p role="status">Không có câu hỏi phù hợp với bộ lọc này.</p>
      )}

      {visibleRows.map(({ draft, number, errors }) => {
        const { question } = draft
        const isEditing = editingId === draft.id

        const firstLine = draft.sourceLines[0]
        const lastLine = draft.sourceLines.at(-1)

        return (
          <article
            key={draft.id}
            className={`question-import-item ${
              errors.length > 0 ? 'draft-invalid' : ''
            }`}
          >
            <h4>
              Câu {number}. {question.content || '(Chưa có nội dung)'}
            </h4>

            {firstLine && (
              <p className="draft-source">
                Trang {firstLine.page} · Cột {firstLine.column}
                {lastLine &&
                  lastLine.page !== firstLine.page &&
                  ` → Trang ${lastLine.page}`}
              </p>
            )}

            {draft.images.length > 0 && (
              <div className="draft-images">
                {draft.images.map((image, imageIndex) => (
                  <img
                    key={imageIndex}
                    src={image}
                    alt={`Hình ${imageIndex + 1} của câu ${number}`}
                    loading="lazy"
                  />
                ))}
              </div>
            )}

            {draft.suggestedImages.length > 0 && (
              <div className="draft-suggested-box" role="region">
                <p className="draft-suggested-title">
                  Ảnh tự phát hiện từ PDF ({draft.suggestedImages.length}) — chờ
                  xác nhận
                </p>

                <div className="draft-images">
                  {draft.suggestedImages.map((image, imageIndex) => (
                    <img
                      key={imageIndex}
                      src={image}
                      alt={`Ảnh đề xuất ${imageIndex + 1} của câu ${number}`}
                      loading="lazy"
                    />
                  ))}
                </div>

                <div className="draft-suggested-actions">
                  {onConfirmSuggestedImages && (
                    <button
                      type="button"
                      className="draft-suggested-confirm"
                      disabled={disabled || editingId !== null}
                      onClick={() => onConfirmSuggestedImages(draft.id)}
                    >
                      Xác nhận ảnh
                    </button>
                  )}

                  {onOpenSource && (
                    <button
                      type="button"
                      disabled={disabled || editingId !== null}
                      onClick={() => onOpenSource(draft.id)}
                    >
                      ✂ Cắt lại
                    </button>
                  )}

                  {onDismissSuggestedImages && (
                    <button
                      type="button"
                      disabled={disabled || editingId !== null}
                      onClick={() => onDismissSuggestedImages(draft.id)}
                    >
                      ✕ Bỏ đề xuất
                    </button>
                  )}
                </div>
              </div>
            )}

            {draft.sourceExcerpt && (
              <details>
                <summary>Đoạn trích làm căn cứ</summary>
                <blockquote>{draft.sourceExcerpt}</blockquote>
              </details>
            )}

            <ul className="draft-options">
              {question.options.map((option, optionIndex) => (
                <li
                  key={optionIndex}
                  className={option.isCorrect ? 'draft-correct' : ''}
                >
                  {String.fromCharCode(65 + optionIndex)}.{' '}
                  {option.content || '(Trống)'}
                  {option.isCorrect && ' (Đúng)'}
                </li>
              ))}
            </ul>

            {question.explanation && (
              <details>
                <summary>Giải thích</summary>
                <p>{question.explanation}</p>
              </details>
            )}

            {errors.length > 0 && (
              <ul className="draft-errors">
                {errors.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}

            {draft.warnings.length > 0 && (
              <details className="draft-warnings">
                <summary>
                  Cảnh báo khi phân tích ({draft.warnings.length})
                </summary>

                <ul>
                  {draft.warnings.map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                </ul>
              </details>
            )}

            {!isEditing && (
              <div className="question-import-item-actions">
                <button
                  type="button"
                  disabled={disabled || editingId !== null}
                  onClick={() => onEdit(draft.id)}
                >
                  Chỉnh sửa
                </button>

                {onOpenSource && (
                  <button
                    type="button"
                    disabled={disabled || editingId !== null}
                    onClick={() => onOpenSource(draft.id)}
                  >
                    Trang gốc và ảnh ({draft.images.length}/
                    {MAX_IMAGES_PER_QUESTION})
                  </button>
                )}

                <button
                  type="button"
                  className="question-import-delete-button"
                  disabled={disabled || editingId !== null}
                  onClick={async () => {
                    const message =
                      draft.images.length > 0
                        ? `Xóa câu ${number} cùng ${draft.images.length} ảnh đã cắt?`
                        : `Xóa câu ${number}?`

                    if (
                      await ask({
                        title: 'Xóa câu hỏi nháp?',
                        description: message,
                        confirmLabel: 'Xóa câu',
                        tone: 'danger',
                      })
                    ) {
                      onDelete(draft.id)
                    }
                  }}
                >
                  Xóa câu
                </button>
              </div>
            )}

            {isEditing && (
              <QuestionForm
                key={draft.id}
                subjectId={subjectId}
                draftQuestion={question}
                onSaveDraft={(updated) => onUpdate(draft.id, updated)}
                onSuccess={() => {}}
                onCancel={() => onEdit(null)}
              />
            )}
          </article>
        )
      })}
    </section>
  )
}
