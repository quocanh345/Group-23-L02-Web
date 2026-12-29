import { useEffect, useRef, useState } from 'react'
import { aiApi } from '../api/ai'
import type { SolveBatchItem } from '../api/ai'
import type { AiQuota, Question } from '../api/types'
import { questionsApi } from '../api/questions'
import './AiSolveBatchPanel.css'

type SetQuestion = Question & { position: number }

interface Props {
  setId: number
  questions: SetQuestion[]
  onExplanationSaved: (questionId: number, explanation: string) => void
  onQuestionUpdated: (question: Question) => void
}

type Scope = 'selected' | 'missing' | 'all'

const MAX_BATCH_SIZE = 10
const MAX_BATCH_CHARS = 20000

function questionLength(question: Question): number {
  return (
    question.content.length +
    question.options.reduce((total, option) => total + option.content.length, 0)
  )
}

function createBatches(questions: SetQuestion[]): SetQuestion[][] {
  const batches: SetQuestion[][] = []
  let current: SetQuestion[] = []
  let currentChars = 0

  for (const question of questions) {
    const chars = questionLength(question)

    if (
      current.length > 0 &&
      (current.length >= MAX_BATCH_SIZE ||
        currentChars + chars > MAX_BATCH_CHARS)
    ) {
      batches.push(current)
      current = []
      currentChars = 0
    }

    current.push(question)
    currentChars += chars
  }

  if (current.length > 0) {
    batches.push(current)
  }

  return batches
}

export default function AiSolveBatchPanel({
  setId,
  questions,
  onExplanationSaved,
  onQuestionUpdated,
}: Props) {
  const [scope, setScope] = useState<Scope>('missing')
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [quota, setQuota] = useState<AiQuota | null>(null)
  const [quotaError, setQuotaError] = useState('')
  const [results, setResults] = useState<Record<number, SolveBatchItem>>({})
  const [failedIds, setFailedIds] = useState<number[]>([])
  const [completedGroups, setCompletedGroups] = useState(0)
  const [totalGroups, setTotalGroups] = useState(0)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [stopped, setStopped] = useState(false)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [saveError, setSaveError] = useState('')
  const [savedIds, setSavedIds] = useState<number[]>([])
  const [savedSolutionsLoading, setSavedSolutionsLoading] = useState(true)
  const [savedSolutionsError, setSavedSolutionsError] = useState('')
  const [savedResultIds, setSavedResultIds] = useState<number[]>([])
  const [reviewTarget, setReviewTarget] = useState<{
    question: SetQuestion
    result: SolveBatchItem
  } | null>(null)

  const reviewDialogRef = useRef<HTMLDialogElement>(null)

  const runningRef = useRef(false)
  const stopRef = useRef(false)
  const mountedRef = useRef(true)
  const [detailLevel, setDetailLevel] = useState<'concise' | 'detailed'>(
    'concise',
  )

  useEffect(() => {
    mountedRef.current = true

    void aiApi
      .getQuota()
      .then((response) => {
        if (mountedRef.current) setQuota(response.data)
      })
      .catch((err: unknown) => {
        if (mountedRef.current) {
          setQuotaError(
            err instanceof Error ? err.message : 'Không thể tải quota AI.',
          )
        }
      })

    return () => {
      mountedRef.current = false
      stopRef.current = true
    }
  }, [])

  useEffect(() => {
    let active = true

    async function loadSavedSolutions() {
      try {
        const response = await aiApi.getSavedSolutions(setId, detailLevel)

        // Bỏ qua phản hồi cũ nếu đã đổi đề hoặc mức giải thích.
        if (!active) return

        const savedResults = response.data.results

        const nextResults: Record<number, SolveBatchItem> = {}

        for (const result of savedResults) {
          nextResults[result.questionId] = result
        }

        setResults(nextResults)
        setSavedResultIds(savedResults.map((result) => result.questionId))
      } catch (err) {
        if (!active) return

        setSavedSolutionsError(
          err instanceof Error
            ? err.message
            : 'Không thể tải lại lời giải AI đã lưu.',
        )
      } finally {
        if (active) {
          setSavedSolutionsLoading(false)
        }
      }
    }

    void loadSavedSolutions()

    return () => {
      active = false
    }
  }, [setId, detailLevel])

  useEffect(() => {
    const dialog = reviewDialogRef.current
    if (!dialog) return

    if (reviewTarget) {
      if (!dialog.open) dialog.showModal()
    } else if (dialog.open) {
      dialog.close()
    }
  }, [reviewTarget])

  // Câu hỏi có nội dung hợp lệ và chưa có kết quả AI ở mức đang chọn.
  const canSendToAi = (question: SetQuestion) =>
    questionLength(question) <= MAX_BATCH_CHARS && !results[question.id]

  // Những câu chưa có lời giải chính thức.
  const eligible = questions.filter(
    (question) => !question.explanation?.trim() && canSendToAi(question),
  )

  // Xác định câu hỏi sẽ gửi theo phạm vi người dùng chọn.
  const targetQuestions =
    scope === 'selected'
      ? questions.filter(
          (question) =>
            selectedIds.includes(question.id) && canSendToAi(question),
        )
      : eligible

  const batches = createBatches(targetQuestions)

  function toggleSelected(id: number) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    )
  }

  async function runBatches(groups: SetQuestion[][]) {
    if (runningRef.current || groups.length === 0) return

    runningRef.current = true
    stopRef.current = false

    setRunning(true)
    setStopped(false)
    setError('')
    setCompletedGroups(0)
    setTotalGroups(groups.length)

    const failed: number[] = []

    try {
      for (const [index, group] of groups.entries()) {
        if (stopRef.current) {
          setStopped(true)
          break
        }

        try {
          const response = await aiApi.solveBatch(
            group.map((question) => question.id),
            detailLevel,
          )

          if (!mountedRef.current) break

          setQuota(response.data.quota)

          setResults((current) => {
            const next = { ...current }

            for (const item of response.data.results) {
              next[item.questionId] = item
            }

            return next
          })

          setFailedIds((current) =>
            current.filter(
              (id) => !group.some((question) => question.id === id),
            ),
          )
        } catch (err) {
          if (!mountedRef.current) break

          failed.push(...group.map((question) => question.id))

          const message =
            err instanceof Error ? err.message : 'Không thể giải nhóm câu hỏi.'

          setError(`Nhóm ${index + 1}: ${message}`)

          // Dừng khi gặp lỗi thay vì tiếp tục tiêu thụ quota.
          stopRef.current = true
        } finally {
          if (mountedRef.current) {
            setCompletedGroups(index + 1)
          }
        }
      }

      if (mountedRef.current && failed.length > 0) {
        setFailedIds((current) => [...new Set([...current, ...failed])])
      }
    } finally {
      runningRef.current = false

      if (mountedRef.current) {
        setRunning(false)
      }
    }
  }

  async function handleSaveExplanation(
    question: SetQuestion,
    result: SolveBatchItem,
  ) {
    if (savingId !== null) return

    if (
      result.status !== 'solved' ||
      result.matchesSavedAnswer !== true ||
      !result.explanation.trim() ||
      question.explanation?.trim()
    ) {
      return
    }

    setSavingId(question.id)
    setSaveError('')

    try {
      await questionsApi.update(question.id, {
        explanation: result.explanation.trim(),
      })

      setSavedIds((current) => [...new Set([...current, question.id])])

      onExplanationSaved(question.id, result.explanation.trim())
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Không thể lưu lời giải thích AI.',
      )
    } finally {
      setSavingId(null)
    }
  }

  async function handleApplyAiAnswer(
    question: SetQuestion,
    result: SolveBatchItem,
  ) {
    if (
      savingId !== null ||
      runningRef.current ||
      result.status !== 'solved' ||
      result.matchesSavedAnswer !== false ||
      result.suggestedOptionId === null
    ) {
      return
    }

    const suggestedOption = question.options.find(
      (option) => option.id === result.suggestedOptionId,
    )

    const originalOption = question.options.find((option) => option.isCorrect)

    if (!suggestedOption || !originalOption) {
      setSaveError('Không xác định được đáp án cần thay đổi.')
      return
    }

    setSavingId(question.id)
    setSaveError('')

    try {
      // Đọc dữ liệu mới nhất để tránh ghi đè câu hỏi đã được sửa.
      const response = await questionsApi.getById(question.id)
      const latest = response.data

      const optionsUnchanged =
        latest.options.length === question.options.length &&
        latest.options.every((option) =>
          question.options.some(
            (original) =>
              original.id === option.id &&
              original.content === option.content &&
              original.isCorrect === option.isCorrect &&
              original.position === option.position,
          ),
        )

      if (
        latest.updatedAt !== question.updatedAt ||
        latest.content !== question.content ||
        !optionsUnchanged
      ) {
        setSaveError(
          'Câu hỏi đã được chỉnh sửa ở nơi khác. Vui lòng tải lại trang và kiểm tra trước khi áp dụng.',
        )
        return
      }

      const sortedOptions = [...latest.options].sort(
        (a, b) => a.position - b.position,
      )

      const updated = await questionsApi.update(question.id, {
        options: sortedOptions.map((option) => ({
          content: option.content,
          isCorrect: option.id === result.suggestedOptionId,
        })),
        // Chỉ bổ sung giải thích nếu chưa có, không ghi đè nội dung cũ.
        ...(!latest.explanation?.trim() && result.explanation.trim()
          ? { explanation: result.explanation.trim() }
          : {}),
      })

      onQuestionUpdated(updated.data)

      // Kết quả AI cũ không còn hợp lệ sau khi cập nhật câu hỏi.
      setResults((current) => {
        const next = { ...current }
        delete next[question.id]
        return next
      })

      setSavedResultIds((current) => current.filter((id) => id !== question.id))
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật đáp án câu hỏi.',
      )
    } finally {
      setSavingId(null)
    }
  }

  function handleRun() {
    if (runningRef.current) return

    if (quota && quota.remaining < batches.length) {
      setError(
        `Không đủ lượt AI. Cần khoảng ${batches.length} lượt, hiện còn ${quota.remaining} lượt.`,
      )
      return
    }

    void runBatches(batches)
  }

  function handleRetry() {
    if (runningRef.current || savedSolutionsLoading) return

    const failedQuestions = questions.filter(
      (question) =>
        failedIds.includes(question.id) &&
        !results[question.id] &&
        questionLength(question) <= MAX_BATCH_CHARS,
    )

    const retryBatches = createBatches(failedQuestions)

    if (retryBatches.length === 0) return

    if (!quota || quota.remaining < retryBatches.length) {
      setError(
        `Không đủ lượt AI để thử lại. Cần tối đa ${retryBatches.length} lượt, ` +
          `hiện còn ${quota?.remaining ?? 'chưa xác định'} lượt.`,
      )
      return
    }

    void runBatches(retryBatches)
  }

  const sortedResults = questions
    .filter((question) => {
      const result = results[question.id]

      if (!result) return false

      // Luôn hiển thị đề xuất sai khác để người dùng xem xét.
      if (result.matchesSavedAnswer === false) return true

      // Các kết quả đã có giải thích chính thức thì không cần hiện lại.
      return !question.explanation?.trim()
    })
    .map((question) => ({
      question,
      result: results[question.id],
    }))

  return (
    <section className="ai-batch-panel">
      <h2>✨ AI giải đề kiểm tra</h2>

      {savedSolutionsLoading && (
        <p role="status">Đang tải lời giải AI đã lưu...</p>
      )}

      {savedSolutionsError && (
        <p className="status-error" role="alert">
          {savedSolutionsError}
        </p>
      )}

      {!savedSolutionsLoading && savedResultIds.length > 0 && (
        <p className="ai-batch-match">
          ✓ Đã tải {savedResultIds.length} lời giải AI từ hệ thống.
        </p>
      )}

      <p>
        Chọn các câu hỏi cần AI giải. Hệ thống sẽ chia thành từng nhóm tối đa 10
        câu và 20.000 ký tự.
      </p>

      <div className="ai-batch-config">
        <div className="ai-batch-detail-field">
          <label htmlFor="ai-solve-detail-level">Mức giải thích</label>

          <select
            id="ai-solve-detail-level"
            value={detailLevel}
            disabled={running || savedSolutionsLoading}
            onChange={(event) => {
              const nextLevel = event.target.value as 'concise' | 'detailed'

              setResults({})
              setSavedResultIds([])
              setFailedIds([])
              setCompletedGroups(0)
              setTotalGroups(0)
              setError('')
              setSaveError('')
              setSavedSolutionsError('')
              setSavedSolutionsLoading(true)
              setSelectedIds([])

              setDetailLevel(nextLevel)
            }}
          >
            <option value="concise">Ngắn gọn</option>
            <option value="detailed">Chi tiết</option>
          </select>
        </div>

        <fieldset className="ai-batch-scope-fieldset" disabled={running}>
          <legend>Phạm vi giải</legend>

          <div className="ai-batch-scope-options">
            <label>
              <input
                type="radio"
                name="ai-solve-scope"
                checked={scope === 'missing'}
                onChange={() => setScope('missing')}
              />
              Câu chưa có lời giải ({eligible.length})
            </label>

            <label>
              <input
                type="radio"
                name="ai-solve-scope"
                checked={scope === 'selected'}
                onChange={() => setScope('selected')}
              />
              Các câu đã chọn
            </label>

            <label>
              <input
                type="radio"
                name="ai-solve-scope"
                checked={scope === 'all'}
                onChange={() => setScope('all')}
              />
              Toàn đề (bỏ qua câu đã có lời giải)
            </label>
          </div>
        </fieldset>
      </div>

      {scope === 'selected' && (
        <div className="ai-batch-selection">
          {questions.map((question) => {
            const tooLong = questionLength(question) > MAX_BATCH_CHARS
            const alreadySolved = !!results[question.id]
            const disabled = tooLong || alreadySolved

            return (
              <label key={question.id}>
                <input
                  type="checkbox"
                  checked={selectedIds.includes(question.id)}
                  disabled={running || savedSolutionsLoading || disabled}
                  onChange={() => toggleSelected(question.id)}
                />
                Câu {question.position}: {question.content}
                {tooLong
                  ? ' (vượt giới hạn 20.000 ký tự)'
                  : alreadySolved
                    ? ' (đã có kết quả AI ở mức giải thích này)'
                    : question.explanation?.trim()
                      ? ' (đã có giải thích chính thức, có thể chọn để AI kiểm tra)'
                      : ''}
              </label>
            )
          })}
        </div>
      )}

      <div className="ai-batch-summary">
        <p>
          <strong>Số câu sẽ gửi:</strong> {targetQuestions.length}
        </p>

        <p>
          <strong>Số nhóm / lượt AI dự kiến:</strong> {batches.length}
        </p>

        <p>
          <strong>Quota còn lại:</strong>{' '}
          {quota ? `${quota.remaining}/${quota.limit}` : 'Đang kiểm tra...'}
        </p>
      </div>

      {quotaError && (
        <p className="status-error" role="alert">
          {quotaError}
        </p>
      )}

      {error && (
        <p className="status-error" role="alert">
          {error}
        </p>
      )}

      {running && (
        <p role="status">
          Đang xử lý nhóm {Math.min(completedGroups + 1, totalGroups)} /
          {totalGroups}...
        </p>
      )}

      {(running || completedGroups > 0) && (
        <progress
          value={completedGroups}
          max={Math.max(1, totalGroups)}
          aria-label="Tiến trình AI giải đề"
        />
      )}

      <div className="ai-batch-actions">
        <button
          type="button"
          disabled={
            running ||
            savedSolutionsLoading ||
            !quota ||
            targetQuestions.length === 0 ||
            quota.remaining < batches.length
          }
          onClick={handleRun}
        >
          {running ? 'Đang giải...' : '✨ Bắt đầu AI giải'}
        </button>

        {running && (
          <button
            type="button"
            disabled={stopped}
            onClick={() => {
              stopRef.current = true
              setStopped(true)
            }}
          >
            {stopped ? 'Đang chờ dừng...' : 'Dừng sau nhóm hiện tại'}
          </button>
        )}

        {!running && failedIds.length > 0 && (
          <button type="button" onClick={handleRetry}>
            Thử lại {failedIds.length} câu lỗi
          </button>
        )}
      </div>

      {stopped && !running && (
        <p role="status">
          Đã dừng. Những nhóm đã giải thành công vẫn được giữ trên màn hình.
        </p>
      )}

      {saveError && (
        <p className="status-error" role="alert">
          {saveError}
        </p>
      )}

      {sortedResults.length > 0 && (
        <div className="ai-batch-results">
          <h3>Kết quả AI ({sortedResults.length} câu)</h3>

          {sortedResults.map(({ question, result }) => {
            const suggestedOption = question.options.find(
              (option) => option.id === result.suggestedOptionId,
            )

            return (
              <article key={question.id} className="ai-batch-result">
                <h4>
                  Câu {question.position}: {question.content}
                </h4>

                {result.status === 'insufficient_context' ? (
                  <p>⚠ AI không đủ dữ kiện để giải câu này.</p>
                ) : (
                  <p>
                    <strong>Đáp án AI đề xuất:</strong>{' '}
                    {suggestedOption?.content ?? 'Không xác định'}
                  </p>
                )}

                <p>
                  <strong>Giải thích:</strong> {result.explanation}
                </p>

                {result.matchesSavedAnswer === true && (
                  <p className="ai-batch-match">
                    ✓ AI đồng ý với đáp án đã lưu.
                  </p>
                )}

                {result.matchesSavedAnswer === false && (
                  <div className="ai-batch-answer-review">
                    <p className="ai-batch-mismatch">
                      ⚠ AI đề xuất đáp án khác đáp án đã lưu. Vui lòng kiểm tra
                      trước khi áp dụng.
                    </p>

                    <button
                      type="button"
                      disabled={savingId !== null || running}
                      onClick={() => setReviewTarget({ question, result })}
                    >
                      {savingId === question.id
                        ? 'Đang cập nhật...'
                        : 'Xem và xác nhận sửa đáp án'}
                    </button>
                  </div>
                )}

                {result.status === 'solved' &&
                  result.matchesSavedAnswer === true &&
                  !question.explanation?.trim() && (
                    <div className="ai-batch-save-action">
                      {savedIds.includes(question.id) ? (
                        <p className="ai-batch-match" role="status">
                          ✓ Đã lưu lời giải thích AI.
                        </p>
                      ) : (
                        <button
                          type="button"
                          disabled={savingId !== null || running}
                          onClick={() =>
                            void handleSaveExplanation(question, result)
                          }
                        >
                          {savingId === question.id
                            ? 'Đang lưu...'
                            : 'Lưu giải thích AI'}
                        </button>
                      )}
                    </div>
                  )}
              </article>
            )
          })}
        </div>
      )}

      <dialog
        ref={reviewDialogRef}
        className="ai-batch-confirm-dialog"
        aria-labelledby="ai-answer-confirm-title"
        onClose={() => setReviewTarget(null)}
      >
        {reviewTarget && (
          <div className="ai-batch-confirm-content">
            <div className="ai-batch-confirm-heading">
              <span className="ai-batch-confirm-icon" aria-hidden="true">
                ⚠
              </span>

              <div>
                <h3 id="ai-answer-confirm-title">Xác nhận thay đổi đáp án</h3>

                <p>Kiểm tra đề xuất của AI trước khi cập nhật câu hỏi.</p>
              </div>
            </div>

            <p className="ai-batch-confirm-question">
              {reviewTarget.question.content}
            </p>

            <div className="ai-batch-confirm-comparison">
              <div>
                <span>Đáp án đang lưu</span>

                <strong>
                  {reviewTarget.question.options.find(
                    (option) => option.isCorrect,
                  )?.content ?? 'Không xác định'}
                </strong>
              </div>

              <div>
                <span>AI đề xuất</span>

                <strong>
                  {reviewTarget.question.options.find(
                    (option) =>
                      option.id === reviewTarget.result.suggestedOptionId,
                  )?.content ?? 'Không xác định'}
                </strong>
              </div>
            </div>

            <p className="ai-batch-confirm-warning">
              AI có thể đưa ra đáp án chưa chính xác. Thay đổi này sẽ cập nhật
              câu hỏi trong ngân hàng và có thể ảnh hưởng đến các đề khác đang
              sử dụng câu hỏi đó.
            </p>

            <div className="ai-batch-confirm-actions">
              <button
                type="button"
                className="ai-batch-confirm-cancel"
                onClick={() => setReviewTarget(null)}
              >
                Hủy
              </button>

              <button
                type="button"
                className="ai-batch-confirm-submit"
                disabled={savingId !== null || running}
                onClick={() => {
                  const { question, result } = reviewTarget

                  setReviewTarget(null)
                  void handleApplyAiAnswer(question, result)
                }}
              >
                Xác nhận cập nhật
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  )
}
