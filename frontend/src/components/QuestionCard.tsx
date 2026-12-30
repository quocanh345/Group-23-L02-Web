import { useAiQuota } from '../context/ai-quota'
import { useState } from 'react'
import { aiApi } from '../api/ai'
import type { SolveQuestionResult } from '../api/ai'
import type { AiSolutionDetailLevel, Question } from '../api/types'
import { useToast } from '../context/toast-context'
import LibraryQuestion from './LibraryQuestion'
import {
  Pencil,
  Trash2,
  Sparkles,
  TriangleAlert,
  CircleCheck,
} from 'lucide-react'

interface QuestionCardProps {
  question: Question
  onEdit: (question: Question) => void
  onDelete: (question: Question) => void
  number: number
}

export default function QuestionCard({
  question,
  onEdit,
  onDelete,
  number,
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
    <article className="ui-card library-question">
      <LibraryQuestion number={number} question={question} />
      <div className="library-actions">
        <button
          type="button"
          className="ui-button library-ai"
          disabled={solving}
          onClick={() => void handleAiSolve(detailLevel)}
        >
          <Sparkles size={17} aria-hidden="true" />
          {solving ? 'Đang giải…' : 'Giải bằng AI'}
        </button>
        <button
          type="button"
          className="ui-button ui-button-ghost"
          aria-label={`Sửa câu hỏi ${number}`}
          onClick={() => onEdit(question)}
        >
          <Pencil size={16} aria-hidden="true" />
          Sửa
        </button>
        <button
          type="button"
          className="ui-button ui-button-ghost library-delete"
          aria-label={`Xóa câu hỏi ${number}`}
          onClick={() => onDelete(question)}
        >
          <Trash2 size={16} aria-hidden="true" />
          Xóa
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
              <Sparkles size={18} aria-hidden="true" /> Lời giải AI
              {solveResult.cached ? ' (đã lưu)' : ''}
            </h4>

            <div
              className="ux-segmented-sm"
              role="group"
              aria-label="Mức độ chi tiết"
            >
              <button
                type="button"
                aria-pressed={detailLevel === 'concise'}
                className={detailLevel === 'concise' ? 'active' : ''}
                disabled={solving}
                onClick={() => void handleAiSolve('concise')}
              >
                Ngắn gọn
              </button>
              <button
                type="button"
                aria-pressed={detailLevel === 'detailed'}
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
              <strong>
                <TriangleAlert size={17} aria-hidden="true" /> Cần kiểm tra thủ
                công
              </strong>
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
                  <CircleCheck size={17} aria-hidden="true" /> AI đồng ý với đáp
                  án đã lưu.
                </p>
              ) : (
                <div className="question-ai-mismatch" role="status">
                  <strong>
                    <TriangleAlert size={17} aria-hidden="true" /> AI đề xuất
                    đáp án khác đáp án đã lưu.
                  </strong>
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
                        Xem lại và lưu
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
