import { useState } from 'react'
import { AlertTriangle, Sparkles } from 'lucide-react'
import { aiApi, type SavedAiSolution } from '../api/ai'
import { ApiError } from '../api/client'
import type { AiSolutionDetailLevel } from '../api/types'
import { useAiQuota } from '../context/ai-quota'
import { useToast } from '../context/toast-context'

interface AiExplainOption {
  id: number
  content: string
  position: number
}

interface AiExplainBoxProps {
  questionId: number
  options: AiExplainOption[]
  initialSolution?: SavedAiSolution | null
  hasOfficialExplanation?: boolean
}

function getSolveError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'AI_QUOTA_EXCEEDED') {
      return 'Bạn đã hết lượt sử dụng AI hôm nay.'
    }
    if (error.code === 'AI_PROVIDER_ERROR') {
      return 'Dịch vụ AI tạm thời gián đoạn. Vui lòng thử lại sau.'
    }
    return error.message
  }
  return 'Không thể yêu cầu AI giải thích lúc này. Vui lòng thử lại.'
}

export default function AiExplainBox({
  questionId,
  options,
  initialSolution = null,
  hasOfficialExplanation = false,
}: AiExplainBoxProps) {
  const toast = useToast()
  const { setQuota } = useAiQuota()
  const [detailLevel, setDetailLevel] = useState<AiSolutionDetailLevel>(
    initialSolution?.detailLevel ?? 'concise',
  )
  const [solutionsByLevel, setSolutionsByLevel] = useState<
    Partial<Record<AiSolutionDetailLevel, SavedAiSolution>>
  >(() =>
    initialSolution ? { [initialSolution.detailLevel]: initialSolution } : {},
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const activeSolution =
    solutionsByLevel[detailLevel] ??
    (initialSolution?.detailLevel === detailLevel ? initialSolution : undefined)

  async function requestExplain(level: AiSolutionDetailLevel) {
    if (loading) return

    setDetailLevel(level)
    setError('')

    if (solutionsByLevel[level]) {
      return
    }

    setLoading(true)

    try {
      const response = await aiApi.solveQuestion(questionId, level)
      const data = response.data
      setQuota(data.quota)

      setSolutionsByLevel((current) => ({
        ...current,
        [level]: data,
      }))

      if (data.cached) {
        toast.info('Đã mở lời giải AI từ bộ nhớ đệm (không tốn lượt).')
      } else {
        toast.success(
          `AI đã giải thích xong (còn ${data.quota.remaining}/${data.quota.limit} lượt hôm nay).`,
        )
      }
    } catch (err) {
      const message = getSolveError(err)
      setError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }

  const suggestedIndex =
    activeSolution?.suggestedOptionId != null
      ? options.findIndex(
          (item) => item.id === activeSolution.suggestedOptionId,
        )
      : -1

  return (
    <div className="ux-ai-explain">
      <div className="ux-ai-explain-header">
        <div className="ux-ai-explain-title">
          <Sparkles size={15} aria-hidden="true" />
          <span>Trợ lý giải thích AI</span>
          {activeSolution?.cached && (
            <span className="ux-badge-soft">Đã lưu cache</span>
          )}
        </div>

        <div className="ux-ai-explain-controls">
          <div
            className="ux-segmented-sm"
            role="group"
            aria-label="Mức độ chi tiết lời giải AI"
          >
            <button
              type="button"
              className={detailLevel === 'concise' ? 'active' : ''}
              disabled={loading}
              onClick={() => {
                setDetailLevel('concise')
                setError('')
              }}
            >
              Ngắn gọn
            </button>
            <button
              type="button"
              className={detailLevel === 'detailed' ? 'active' : ''}
              disabled={loading}
              onClick={() => {
                setDetailLevel('detailed')
                setError('')
              }}
            >
              Chi tiết
            </button>
          </div>

          <button
            type="button"
            className="ux-ai-trigger-btn"
            disabled={loading}
            onClick={() => void requestExplain(detailLevel)}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>
              {loading
                ? 'Đang phân tích...'
                : activeSolution
                  ? 'Đã có lời giải'
                  : 'Hỏi AI giải thích'}
            </span>
          </button>
        </div>
      </div>

      {loading && (
        <div className="ux-skeleton-lines" role="status" aria-live="polite">
          <div className="ux-skeleton-line w-75" />
          <div className="ux-skeleton-line w-100" />
          <div className="ux-skeleton-line w-60" />
        </div>
      )}

      {error && !loading && (
        <p className="status-error ux-ai-explain-error" role="alert">
          {error}
        </p>
      )}

      {!loading && activeSolution && (
        <div className="ux-ai-explain-body" aria-live="polite">
          {activeSolution.status === 'insufficient_context' ||
          activeSolution.suggestedOptionId === null ? (
            <div className="ux-ai-warn-note">
              <AlertTriangle size={15} aria-hidden="true" />
              <div>
                <strong>Câu hỏi cần thêm dữ kiện / kiểm tra thủ công</strong>
                <p>{activeSolution.explanation}</p>
              </div>
            </div>
          ) : (
            <>
              {suggestedIndex >= 0 && (
                <p className="ux-ai-suggested">
                  <strong>Đáp án AI phân tích:</strong>{' '}
                  {String.fromCharCode(65 + suggestedIndex)}.{' '}
                  {options[suggestedIndex].content}
                </p>
              )}
              <p className="ux-ai-text">{activeSolution.explanation}</p>
            </>
          )}
        </div>
      )}

      {!loading && !activeSolution && !error && (
        <p className="ux-ai-placeholder">
          {hasOfficialExplanation
            ? 'Muốn hiểu sâu hơn từng đáp án? Chọn mức độ và bấm "Hỏi AI giải thích".'
            : 'Câu này chưa có lời giải sẵn. Bấm "Hỏi AI giải thích" để xem phân tích ngay tại đây.'}
        </p>
      )}
    </div>
  )
}
