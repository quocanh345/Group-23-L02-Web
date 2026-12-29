import { useAiQuota } from '../context/ai-quota'
import { useState } from 'react'
import { aiApi } from '../api/ai'
import type { SolveQuestionResult } from '../api/ai'
import type { AiSolutionDetailLevel, Question } from '../api/types'
import { useToast } from '../context/toast-context'
import QuestionImages from './QuestionImages'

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
  const toast = useToast()
  const { setQuota } = useAiQuota()
  const [solving, setSolving] = useState(false)
  const [detailLevel, setDetailLevel] =
    useState<AiSolutionDetailLevel>('concise')
  const [solveResult, setSolveResult] = useState<SolveQuestionResult | null>(
    null,
  )
  const [solveError, setSolveError] = useState('')
  const [declinedSave, setDeclinedSave] = useState(false)

  async function handleAiSolve(level: AiSolutionDetailLevel = detailLevel) {
    if (solving) return

    setDetailLevel(level)
    setSolving(true)
    setSolveError('')
    setDeclinedSave(false)

    try {
      const response = await aiApi.solveQuestion(question.id, level)
      setQuota(response.data.quota)
      setSolveResult(response.data)
      if (response.data.cached) {
        toast.info('Đã mở lời giải AI từ bộ nhớ đệm (không tốn lượt).')
      } else {
        toast.success(
          `AI đã giải xong (còn ${response.data.quota.remaining}/${response.data.quota.limit} lượt).`,
        )
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Không thể giải câu hỏi bằng AI. Vui lòng thử lại.'
      setSolveError(message)
      toast.error(message)
    } finally {
      setSolving(false)
    }
  }

  return (
    <article className="question-card">
      <div className="question-card-header">
        <div>
          <h3>{question.content}</h3>

          <div className="question-tags">
            <span>{difficultyLabels[question.difficulty]}</span>
            <span>{question.source === 'manual' ? 'Nhập thủ công' : 'AI'}</span>
            {question.topic && <span>{question.topic}</span>}
            {question.images && question.images.length > 0 && (
              <span>{question.images.length} ảnh</span>
            )}
          </div>
        </div>
      </div>

      <QuestionImages
        images={question.images}
        questionLabel={`câu hỏi #${question.id}`}
      />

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
        <button
          type="button"
          className="question-ai-solve-button"
          disabled={solving || deleting}
          onClick={() => void handleAiSolve(detailLevel)}
        >
          {solving ? 'Đang giải...' : '✨ AI giải'}
        </button>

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
      {solveError && (
        <p className="status-error" role="alert">
          {solveError}
        </p>
      )}

      {solveResult && (
        <section className="question-ai-result" aria-live="polite">
          <div className="ux-ai-explain-header">
            <h4>
              ✨ Kết quả AI giải
              {solveResult.cached ? ' (đã lưu)' : ''}
            </h4>

            <div
              className="ux-segmented-sm"
              role="group"
              aria-label="Mức độ chi tiết"
            >
              <button
                type="button"
                className={detailLevel === 'concise' ? 'active' : ''}
                disabled={solving}
                onClick={() => void handleAiSolve('concise')}
              >
                Ngắn gọn
              </button>
              <button
                type="button"
                className={detailLevel === 'detailed' ? 'active' : ''}
                disabled={solving}
                onClick={() => void handleAiSolve('detailed')}
              >
                Chi tiết
              </button>
            </div>
          </div>
          {solveResult.status === 'insufficient_context' ||
          solveResult.suggestedOptionId === null ? (
            <div className="question-ai-mismatch" role="status">
              <strong>⚠ Cần kiểm tra thủ công</strong>
              <p>{solveResult.explanation}</p>
            </div>
          ) : (
            <>
              <p>
                <strong>Đáp án AI đề xuất: </strong>
                {(() => {
                  const sortedOptions = [...question.options].sort(
                    (a, b) => a.position - b.position,
                  )
                  const optionIndex = sortedOptions.findIndex(
                    (option) => option.id === solveResult.suggestedOptionId,
                  )

                  return optionIndex >= 0
                    ? `${String.fromCharCode(65 + optionIndex)}. ${sortedOptions[optionIndex].content}`
                    : 'Không xác định'
                })()}
              </p>

              <p>
                <strong>Giải thích: </strong>
                {solveResult.explanation}
              </p>

              {solveResult.matchesSavedAnswer ? (
                <p className="question-ai-match">
                  ✓ AI đồng ý với đáp án đã lưu.
                </p>
              ) : (
                <div className="question-ai-mismatch" role="status">
                  <strong>⚠ AI đề xuất đáp án khác đáp án đã lưu.</strong>
                  <p>
                    Hãy kiểm tra lại câu hỏi và lời giải trước khi quyết định
                    thay đổi.
                  </p>
                  <button type="button" onClick={() => onEdit(question)}>
                    Chỉnh sửa câu hỏi
                  </button>
                </div>
              )}

              {!question.explanation?.trim() &&
                solveResult.matchesSavedAnswer &&
                !declinedSave && (
                  <div className="question-ai-save-prompt">
                    <p>
                      Câu hỏi này chưa có lời giải thích. Bạn có muốn sử dụng
                      lời giải thích của AI không?
                    </p>

                    <div className="question-ai-save-actions">
                      <button
                        type="button"
                        onClick={() =>
                          onEdit({
                            ...question,
                            explanation: solveResult.explanation,
                          })
                        }
                      >
                        Lưu lời giải thích
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeclinedSave(true)}
                      >
                        Không lưu
                      </button>
                    </div>
                  </div>
                )}
            </>
          )}
        </section>
      )}
    </article>
  )
}
