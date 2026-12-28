import { useRef, useState } from 'react'
import { aiApi } from '../api/ai'
import type { SolveDraftItem } from '../api/ai'
import type { AiQuota } from '../api/types'
import type { QuestionDraft } from '../lib/questionDraft'
import { countCorrectAnswers } from '../lib/questionDraft'
import { draftSignature } from '../lib/draftSignature'
import './AiSolveDraftPanel.css'

interface Props {
  drafts: QuestionDraft[]
  disabled: boolean
  onApply: (
    id: string,
    signature: string,
    optionIndex: number,
    explanation: string,
  ) => void
}

type StoredResult = {
  signature: string
  result: SolveDraftItem
}

const MAX_COUNT = 10
const MAX_CHARS = 20000

function getLength(draft: QuestionDraft): number {
  return (
    draft.question.content.length +
    draft.question.options.reduce((sum, item) => sum + item.content.length, 0)
  )
}

function canSend(draft: QuestionDraft): boolean {
  const question = draft.question

  return (
    countCorrectAnswers(question) === 0 &&
    draft.images.length === 0 &&
    question.content.trim().length >= 1 &&
    question.content.trim().length <= 5000 &&
    question.options.length >= 2 &&
    question.options.length <= 6 &&
    question.options.every(
      (option) =>
        option.content.trim().length >= 1 &&
        option.content.trim().length <= 1000,
    ) &&
    getLength(draft) <= MAX_CHARS
  )
}

function createGroups(drafts: QuestionDraft[]): QuestionDraft[][] {
  const groups: QuestionDraft[][] = []
  let group: QuestionDraft[] = []
  let chars = 0

  for (const draft of drafts) {
    const nextLength = getLength(draft)

    if (
      group.length > 0 &&
      (group.length >= MAX_COUNT || chars + nextLength > MAX_CHARS)
    ) {
      groups.push(group)
      group = []
      chars = 0
    }

    group.push(draft)
    chars += nextLength
  }

  if (group.length > 0) groups.push(group)

  return groups
}

export default function AiSolveDraftPanel({
  drafts,
  disabled,
  onApply,
}: Props) {
  const [quota, setQuota] = useState<AiQuota | null>(null)
  const [results, setResults] = useState<Record<string, StoredResult>>({})
  const [running, setRunning] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [error, setError] = useState('')
  const [failedIds, setFailedIds] = useState<string[]>([])

  const runningRef = useRef(false)
  const stopRef = useRef(false)

  const missing = drafts.filter(
    (draft) => countCorrectAnswers(draft.question) === 0,
  )

  const candidates = missing.filter(canSend)

  const pending = candidates.filter(
    (draft) =>
      results[draft.id]?.signature !== draftSignature(draft) ||
      results[draft.id]?.result.status !== 'solved',
  )

  // Những câu đã có kết quả "thiếu dữ kiện" không tự gửi lại.
  const unresolved = pending.filter((draft) => {
    const stored = results[draft.id]

    return !(
      stored?.signature === draftSignature(draft) &&
      stored.result.status === 'insufficient_context'
    )
  })

  const groups = createGroups(unresolved)

  async function refreshQuota() {
    try {
      const response = await aiApi.getQuota()
      setQuota(response.data)
      return response.data
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải quota AI.')
      return null
    }
  }

  async function runGroups(batchGroups: QuestionDraft[][]) {
    if (runningRef.current || batchGroups.length === 0 || disabled) return

    runningRef.current = true
    stopRef.current = false
    setStopping(false)
    setRunning(true)
    setError('')
    setFailedIds([])
    setProgress({ done: 0, total: batchGroups.length })

    const failed: string[] = []

    try {
      const currentQuota = await refreshQuota()

      if (!currentQuota) return

      if (currentQuota.remaining < batchGroups.length) {
        setError(
          `Không đủ lượt AI. Dự kiến cần ${batchGroups.length} lượt, hiện còn ${currentQuota.remaining}.`,
        )
        return
      }

      for (let index = 0; index < batchGroups.length; index++) {
        if (stopRef.current) break

        const group = batchGroups[index]

        try {
          const response = await aiApi.solveDrafts(
            group.map((draft) => ({
              draftId: draft.id,
              content: draft.question.content,
              options: draft.question.options.map((option) => ({
                content: option.content,
              })),
              hasImage: draft.images.length > 0,
            })),
          )

          const signatures = new Map(
            group.map((draft) => [draft.id, draftSignature(draft)]),
          )

          setQuota(response.data.quota)

          setResults((current) => {
            const next = { ...current }

            response.data.results.forEach((result) => {
              const signature = signatures.get(result.draftId)

              if (signature) {
                next[result.draftId] = { signature, result }
              }
            })

            return next
          })
        } catch (err) {
          failed.push(...group.map((draft) => draft.id))

          setError(
            err instanceof Error
              ? `Nhóm ${index + 1}: ${err.message}`
              : `Không thể giải nhóm ${index + 1}.`,
          )

          // Không tiếp tục gửi các nhóm sau khi gặp lỗi.
          break
        } finally {
          setProgress((current) => ({
            ...current,
            done: index + 1,
          }))
        }
      }

      setFailedIds(failed)
    } finally {
      runningRef.current = false
      setRunning(false)
      setStopping(false)
      void refreshQuota()
    }
  }

  const visibleResults = drafts.flatMap((draft) => {
    const stored = results[draft.id]

    if (!stored || stored.signature !== draftSignature(draft)) {
      return []
    }

    return [{ draft, result: stored.result }]
  })

  return (
    <section className="ai-draft-panel">
      <h3>✨ AI bổ sung đáp án cho câu hỏi nháp</h3>

      <p>AI chỉ đề xuất đáp án. Bạn cần duyệt và xác nhận trước khi lưu.</p>

      <div className="ai-draft-summary">
        <p>Đang thiếu đáp án: {missing.length} câu</p>
        <p>Có thể gửi AI: {candidates.length} câu</p>
        <p>Còn cần giải: {unresolved.length} câu</p>
        <p>Số nhóm dự kiến: {groups.length}</p>
        <p>
          Quota: {quota ? `${quota.remaining}/${quota.limit}` : 'Chưa kiểm tra'}
        </p>
      </div>

      {missing.length > candidates.length && (
        <p role="status">
          Có {missing.length - candidates.length} câu chưa đủ điều kiện gửi AI
          (ví dụ: có ảnh, thiếu nội dung hoặc lựa chọn không hợp lệ). Vui lòng
          chỉnh sửa thủ công.
        </p>
      )}

      <div className="ai-draft-actions">
        <button
          type="button"
          disabled={running || disabled}
          onClick={() => void refreshQuota()}
        >
          Kiểm tra quota
        </button>

        <button
          type="button"
          disabled={running || disabled || groups.length === 0}
          onClick={() => void runGroups(groups)}
        >
          {running ? 'Đang giải...' : `✨ AI giải ${unresolved.length} câu`}
        </button>

        {running && (
          <button
            type="button"
            disabled={stopping}
            onClick={() => {
              stopRef.current = true
              setStopping(true)
            }}
          >
            {stopping ? 'Đang chờ dừng...' : 'Dừng sau nhóm hiện tại'}
          </button>
        )}

        {!running && failedIds.length > 0 && (
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              void runGroups(
                createGroups(
                  drafts.filter(
                    (draft) => failedIds.includes(draft.id) && canSend(draft),
                  ),
                ),
              )
            }
          >
            Thử lại nhóm lỗi
          </button>
        )}
      </div>

      {running && (
        <p role="status">
          Đang xử lý nhóm {Math.min(progress.done + 1, progress.total)}/
          {progress.total}
        </p>
      )}

      {progress.total > 0 && (
        <progress
          max={progress.total}
          value={progress.done}
          aria-label="Tiến trình AI giải câu hỏi nháp"
        />
      )}

      {error && (
        <p className="status-error" role="alert">
          {error}
        </p>
      )}

      {visibleResults.length > 0 && (
        <div className="ai-draft-results">
          <h4>Đề xuất của AI</h4>

          {visibleResults.map(({ draft, result }) => {
            const index = result.suggestedOptionIndex
            const canApply =
              result.status === 'solved' &&
              index !== null &&
              index >= 0 &&
              index < draft.question.options.length &&
              canSend(draft)

            return (
              <article key={draft.id} className="ai-draft-result">
                <strong>{draft.question.content}</strong>

                {result.status === 'solved' && index !== null ? (
                  <p>
                    Đáp án AI đề xuất:{' '}
                    <strong>
                      {String.fromCharCode(65 + index)}.{' '}
                      {draft.question.options[index]?.content}
                    </strong>
                  </p>
                ) : (
                  <p>AI chưa đủ dữ kiện để chọn đáp án.</p>
                )}

                <p>Giải thích: {result.explanation}</p>

                {canApply && (
                  <button
                    type="button"
                    disabled={running || disabled}
                    onClick={() => {
                      if (
                        !window.confirm(
                          'Sử dụng đáp án và lời giải thích AI cho bản nháp này?',
                        )
                      ) {
                        return
                      }

                      onApply(
                        draft.id,
                        draftSignature(draft),
                        index,
                        result.explanation,
                      )
                    }}
                  >
                    Dùng đáp án đề xuất
                  </button>
                )}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
