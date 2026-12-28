import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  LayoutList,
  Square,
} from 'lucide-react'
import { aiApi, type SavedAiSolution } from '../api/ai'
import { attemptsApi } from '../api/attempts'
import type { AttemptDetails, Difficulty } from '../api/types'
import AiExplainBox from '../components/AiExplainBox'
import AttemptLeaveGuard from '../components/AttemptLeaveGuard'
import ConfirmDialog from '../components/ConfirmDialog'
import QuestionImages from '../components/QuestionImages'
import { useToast } from '../context/toast-context'
import {
  deterministicShuffle,
  loadAttemptLayoutMode,
  loadAttemptPrefs,
  loadFlaggedQuestions,
  saveAttemptLayoutMode,
  saveFlaggedQuestions,
  type AttemptLayoutMode,
} from '../utils/attemptUx'

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
}

type PracticeNavFilter = 'all' | 'unanswered' | 'wrong' | 'flagged'

type PracticeAttemptPageProps = {
  initialAttempt: AttemptDetails
}

export default function PracticeAttemptPage({
  initialAttempt,
}: PracticeAttemptPageProps) {
  const [attempt, setAttempt] = useState(initialAttempt)
  const attemptId = initialAttempt.id
  const navigate = useNavigate()
  const toast = useToast()

  const [prefs] = useState(() => loadAttemptPrefs(attemptId))
  const [layoutMode, setLayoutMode] = useState<AttemptLayoutMode>(() =>
    loadAttemptLayoutMode(),
  )
  const [navFilter, setNavFilter] = useState<PracticeNavFilter>('all')
  const [flaggedIds, setFlaggedIds] = useState<number[]>(() =>
    loadFlaggedQuestions(attemptId),
  )
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [savingQuestionIds, setSavingQuestionIds] = useState<Set<number>>(
    () => new Set(),
  )
  const [savedSolutions, setSavedSolutions] = useState<
    Record<number, SavedAiSolution>
  >({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const didAutoScrollRef = useRef(false)

  const flaggedSet = useMemo(() => new Set(flaggedIds), [flaggedIds])

  const questions = useMemo(() => {
    const base = [...attempt.questions].sort((a, b) => a.position - b.position)
    const ordered = prefs.shuffleQuestions
      ? deterministicShuffle(base, attemptId * 31 + 7)
      : base

    return ordered.map((question) => {
      const sortedOptions = [...question.options].sort(
        (a, b) => a.position - b.position,
      )
      const displayOptions = prefs.shuffleOptions
        ? deterministicShuffle(sortedOptions, attemptId * 97 + question.id * 13)
        : sortedOptions
      return {
        ...question,
        displayOptions,
      }
    })
  }, [
    attempt.questions,
    attemptId,
    prefs.shuffleOptions,
    prefs.shuffleQuestions,
  ])

  const [currentIndex, setCurrentIndex] = useState(() => {
    const firstUnansweredIdx = questions.findIndex(
      (item) => item.selectedOptionId === null,
    )
    return firstUnansweredIdx >= 0 ? firstUnansweredIdx : 0
  })

  const safeIndex = Math.min(currentIndex, Math.max(0, questions.length - 1))

  // Tải sẵn cache lời giải AI (không tốn lượt) để hiển thị tức thì khi xem lời giải
  useEffect(() => {
    let active = true

    aiApi
      .getSavedSolutions({ setId: initialAttempt.set.id })
      .then((response) => {
        if (!active) return
        const map: Record<number, SavedAiSolution> = {}
        for (const item of response.data.results) {
          map[item.questionId] = item
        }
        setSavedSolutions(map)
      })
      .catch(() => {
        // Không ảnh hưởng luồng ôn tập nếu không tải được cache
      })

    return () => {
      active = false
    }
  }, [initialAttempt.set.id])

  useEffect(() => {
    if (didAutoScrollRef.current || layoutMode !== 'list') return
    didAutoScrollRef.current = true

    if (attempt.status !== 'in_progress') return

    const hasAnswered = questions.some((item) => item.selectedOptionId !== null)
    const firstUnanswered = questions.find(
      (item) => item.selectedOptionId === null,
    )

    if (hasAnswered && firstUnanswered) {
      document
        .getElementById(`practice-question-${firstUnanswered.id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [attempt.status, layoutMode, questions])

  const handleToggleFlag = useCallback(
    (questionId: number, questionNumber: number) => {
      const exists = flaggedSet.has(questionId)
      const next = exists
        ? flaggedIds.filter((id) => id !== questionId)
        : [...flaggedIds, questionId]

      setFlaggedIds(next)
      saveFlaggedQuestions(attemptId, next)
      toast.info(
        exists
          ? `Đã bỏ gắn cờ Câu ${questionNumber}`
          : `Đã gắn cờ Câu ${questionNumber} để xem lại`,
        2200,
      )
    },
    [attemptId, flaggedIds, flaggedSet, toast],
  )

  const handleSelectAnswer = useCallback(
    async (questionId: number, optionId: number) => {
      if (
        !attempt ||
        submitting ||
        attempt.status !== 'in_progress' ||
        savingQuestionIds.has(questionId)
      ) {
        return
      }

      const targetQuestion = attempt.questions.find((q) => q.id === questionId)
      if (!targetQuestion || targetQuestion.isCorrect !== undefined) {
        return
      }

      setSavingQuestionIds((current) => {
        const next = new Set(current)
        next.add(questionId)
        return next
      })
      setError('')

      // Optimistic highlight lựa chọn ngay khi bấm
      setAttempt((previous) => ({
        ...previous,
        questions: previous.questions.map((question) =>
          question.id === questionId
            ? { ...question, selectedOptionId: optionId }
            : question,
        ),
      }))

      try {
        const response = await attemptsApi.saveAnswer(attempt.id, {
          questionId,
          selectedOptionId: optionId,
        })

        setAttempt((previous) => ({
          ...previous,
          questions: previous.questions.map((question) =>
            question.id === questionId
              ? {
                  ...question,
                  ...response.data,
                }
              : question,
          ),
        }))
      } catch (err) {
        // Rollback lựa chọn nếu lưu thất bại
        setAttempt((previous) => ({
          ...previous,
          questions: previous.questions.map((question) =>
            question.id === questionId
              ? { ...question, selectedOptionId: null }
              : question,
          ),
        }))
        const message =
          err instanceof Error ? err.message : 'Không thể lưu câu trả lời.'
        setError(message)
        toast.error(message)
      } finally {
        setSavingQuestionIds((current) => {
          const next = new Set(current)
          next.delete(questionId)
          return next
        })
      }
    },
    [attempt, savingQuestionIds, submitting, toast],
  )

  useEffect(() => {
    if (attempt.status === 'submitted') {
      navigate(`/attempts/${attempt.id}/result`, {
        replace: true,
      })
    }
  }, [attempt, navigate])

  async function handleConfirmSubmit() {
    if (!attempt || submitting || savingQuestionIds.size > 0) return

    setSubmitting(true)
    setConfirmOpen(false)
    setError('')

    try {
      const response = await attemptsApi.submit(attempt.id)

      setAttempt(response.data)
      setError('')

      if (response.data.status === 'submitted') {
        toast.success('Đã hoàn thành bài ôn tập!')
        navigate(`/attempts/${response.data.id}/result`, {
          replace: true,
        })
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Không thể nộp bài ôn tập.'
      setError(message)
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  // Phím tắt cho chế độ 1 câu
  useEffect(() => {
    if (layoutMode !== 'focus' || confirmOpen || submitting) return
    if (attempt.status !== 'in_progress') return

    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (
        target &&
        ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)
      ) {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
          return
        }
      }

      const activeQuestion = questions[safeIndex]
      if (!activeQuestion) return

      const key = event.key.toLowerCase()
      if (key === 'arrowright' && safeIndex < questions.length - 1) {
        event.preventDefault()
        setCurrentIndex((index) => Math.min(questions.length - 1, index + 1))
        return
      }
      if (key === 'arrowleft' && safeIndex > 0) {
        event.preventDefault()
        setCurrentIndex((index) => Math.max(0, index - 1))
        return
      }
      if (key === 'f') {
        event.preventDefault()
        handleToggleFlag(activeQuestion.id, safeIndex + 1)
        return
      }

      if (activeQuestion.isCorrect !== undefined) return

      const optionIndexMap: Record<string, number> = {
        a: 0,
        b: 1,
        c: 2,
        d: 3,
        e: 4,
        '1': 0,
        '2': 1,
        '3': 2,
        '4': 3,
        '5': 4,
        '6': 5,
      }
      const optionIdx = optionIndexMap[key]
      if (
        optionIdx !== undefined &&
        optionIdx < activeQuestion.displayOptions.length
      ) {
        event.preventDefault()
        void handleSelectAnswer(
          activeQuestion.id,
          activeQuestion.displayOptions[optionIdx].id,
        )
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    attempt.status,
    confirmOpen,
    handleSelectAnswer,
    handleToggleFlag,
    layoutMode,
    questions,
    safeIndex,
    submitting,
  ])

  if (!attempt) {
    return <p role="alert">{error || 'Không tìm thấy lượt làm bài.'}</p>
  }

  if (attempt.mode !== 'practice') {
    return (
      <p role="alert">
        Lượt làm bài này thuộc chế độ thi thử, không thể mở trong màn hình ôn
        tập.
      </p>
    )
  }

  const submitted = attempt.status === 'submitted'

  if (questions.length === 0) {
    return <p role="alert">Bài ôn tập không có câu hỏi.</p>
  }

  const answeredCount = questions.filter(
    (item) => item.selectedOptionId !== null,
  ).length
  const correctCount = questions.filter(
    (item) => item.isCorrect === true,
  ).length
  const wrongCount = questions.filter((item) => item.isCorrect === false).length
  const unansweredCount = questions.length - answeredCount
  const flaggedCount = questions.filter((item) =>
    flaggedSet.has(item.id),
  ).length
  const progressPercent = Math.round((answeredCount / questions.length) * 100)

  const filteredQuestions = questions
    .map((question, index) => ({ question, index }))
    .filter(({ question }) => {
      if (navFilter === 'unanswered') return question.selectedOptionId === null
      if (navFilter === 'wrong') return question.isCorrect === false
      if (navFilter === 'flagged') return flaggedSet.has(question.id)
      return true
    })

  const visibleEntries =
    layoutMode === 'focus'
      ? questions[safeIndex]
        ? [{ question: questions[safeIndex], index: safeIndex }]
        : []
      : questions.map((question, index) => ({ question, index }))

  function changeLayout(nextMode: AttemptLayoutMode) {
    setLayoutMode(nextMode)
    saveAttemptLayoutMode(nextMode)
  }

  function jumpToQuestion(index: number, questionId: number) {
    setCurrentIndex(index)
    if (layoutMode === 'list') {
      document
        .getElementById(`practice-question-${questionId}`)
        ?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        })
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  return (
    <section className="practice-page ux-attempt-shell">
      <AttemptLeaveGuard
        active={attempt.status === 'in_progress' && !submitting}
        mode="practice"
      />

      <header className="ux-attempt-sticky-bar">
        <div className="ux-attempt-bar-row">
          <div className="ux-attempt-title-block">
            <h1>{attempt.set.title}</h1>
            <div className="ux-attempt-meta-line">
              <span>Chế độ ôn tập</span>
              <span>•</span>
              <span>
                Đã làm {answeredCount}/{questions.length} ({progressPercent}%)
              </span>
              <span className="ux-stat-chip is-correct">
                ✓ Đúng {correctCount}
              </span>
              <span className="ux-stat-chip is-wrong">✗ Sai {wrongCount}</span>
            </div>
          </div>

          <div className="ux-attempt-controls">
            <div
              className="ux-segmented"
              role="group"
              aria-label="Kiểu hiển thị câu hỏi"
            >
              <button
                type="button"
                className={layoutMode === 'focus' ? 'active' : ''}
                onClick={() => changeLayout('focus')}
              >
                <Square size={14} aria-hidden="true" />
                <span>1 câu</span>
              </button>
              <button
                type="button"
                className={layoutMode === 'list' ? 'active' : ''}
                onClick={() => changeLayout('list')}
              >
                <LayoutList size={14} aria-hidden="true" />
                <span>Tất cả</span>
              </button>
            </div>
          </div>
        </div>

        <div className="practice-progress ux-attempt-progress">
          <div
            className="practice-progress-fill"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>

      {error && (
        <p className="status-error" role="alert">
          {error}
        </p>
      )}

      <div className="exam-layout">
        {/* Cột trái: Danh sách câu hỏi */}
        <div className="exam-main">
          <div className="exam-question-list">
            {visibleEntries.map(({ question, index }) => {
              const isFlagged = flaggedSet.has(question.id)
              const isSavingThis = savingQuestionIds.has(question.id)

              return (
                <article
                  key={question.id}
                  id={`practice-question-${question.id}`}
                  className="practice-question-card exam-question-card"
                >
                  <div className="ux-question-topbar">
                    <div className="ux-question-chips">
                      <span className="ux-q-num-badge">Câu {index + 1}</span>
                      <span className="ux-q-meta-chip">
                        {DIFFICULTY_LABELS[question.difficulty]}
                      </span>
                      {question.topic && (
                        <span className="ux-q-meta-chip">{question.topic}</span>
                      )}
                    </div>

                    <button
                      type="button"
                      className={
                        isFlagged ? 'ux-flag-btn flagged' : 'ux-flag-btn'
                      }
                      aria-pressed={isFlagged}
                      onClick={() => handleToggleFlag(question.id, index + 1)}
                    >
                      <Flag size={14} aria-hidden="true" />
                      <span>{isFlagged ? 'Đã gắn cờ' : 'Xem lại sau'}</span>
                    </button>
                  </div>

                  <h2>{question.content}</h2>

                  <QuestionImages
                    images={question.images}
                    questionLabel={`câu ${index + 1}`}
                  />

                  <div className="practice-options">
                    {question.displayOptions.map((option, optIdx) => {
                      const selected = question.selectedOptionId === option.id
                      const correct = question.correctOptionId === option.id
                      const letter = String.fromCharCode(65 + optIdx)

                      return (
                        <button
                          key={option.id}
                          type="button"
                          className={[
                            'practice-option',
                            'ux-option-btn',
                            selected ? 'selected' : '',
                            correct ? 'correct' : '',
                            selected && question.isCorrect === false
                              ? 'incorrect'
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          disabled={
                            isSavingThis ||
                            submitting ||
                            submitted ||
                            question.isCorrect !== undefined
                          }
                          aria-pressed={selected}
                          onClick={() =>
                            void handleSelectAnswer(question.id, option.id)
                          }
                        >
                          <span className="ux-option-letter">{letter}</span>
                          <span className="ux-option-text">
                            {option.content}
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  {question.isCorrect !== undefined && (
                    <div className="practice-feedback" role="status">
                      <strong>
                        {question.isCorrect
                          ? '✓ Chính xác!'
                          : '✗ Chưa chính xác'}
                      </strong>

                      {question.explanation && (
                        <p>
                          <strong>Giải thích:</strong> {question.explanation}
                        </p>
                      )}

                      <AiExplainBox
                        questionId={question.id}
                        options={question.options}
                        initialSolution={savedSolutions[question.id] ?? null}
                        hasOfficialExplanation={Boolean(
                          question.explanation?.trim(),
                        )}
                      />
                    </div>
                  )}
                </article>
              )
            })}
          </div>

          {layoutMode === 'focus' && questions.length > 1 && (
            <div className="ux-focus-pager">
              <button
                type="button"
                className="ux-btn-secondary"
                disabled={safeIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft size={16} aria-hidden="true" />
                <span>Câu trước</span>
              </button>

              <span className="ux-shortcut-hint">
                Phím tắt: A–D chọn • F gắn cờ • ←/→ chuyển câu
              </span>

              <button
                type="button"
                className="ux-btn-primary"
                disabled={safeIndex >= questions.length - 1}
                onClick={() =>
                  setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))
                }
              >
                <span>Câu tiếp</span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          )}

          {submitted ? (
            <div className="practice-result" role="status">
              <h2>Đã hoàn thành bài ôn tập!</h2>

              <p>
                Số câu đúng: {attempt.correctCount}/{attempt.totalQuestions}
              </p>

              <p>Điểm: {attempt.score ?? 0}/10</p>

              <Link
                to={`/attempts/${attempt.id}/result`}
                className="practice-submit-button"
              >
                Xem kết quả chi tiết
              </Link>
            </div>
          ) : (
            <div className="practice-submit-footer">
              <button
                type="button"
                className="practice-submit-button"
                disabled={submitting || savingQuestionIds.size > 0}
                onClick={() => setConfirmOpen(true)}
              >
                {submitting ? 'Đang nộp bài...' : 'Kết thúc ôn tập'}
              </button>
            </div>
          )}
        </div>

        {/* Cột phải: Điều hướng câu hỏi */}
        <aside className="exam-navigation">
          <div className="ux-nav-head">
            <h3>Bản đồ câu hỏi</h3>
            <span>
              {answeredCount}/{questions.length}
            </span>
          </div>

          <div className="ux-nav-filters" role="group" aria-label="Lọc câu hỏi">
            <button
              type="button"
              className={navFilter === 'all' ? 'active' : ''}
              onClick={() => setNavFilter('all')}
            >
              Tất cả ({questions.length})
            </button>
            <button
              type="button"
              className={navFilter === 'unanswered' ? 'active' : ''}
              onClick={() => setNavFilter('unanswered')}
            >
              Chưa làm ({unansweredCount})
            </button>
            <button
              type="button"
              className={navFilter === 'wrong' ? 'active' : ''}
              onClick={() => setNavFilter('wrong')}
            >
              Sai ({wrongCount})
            </button>
            <button
              type="button"
              className={navFilter === 'flagged' ? 'active' : ''}
              onClick={() => setNavFilter('flagged')}
            >
              Gắn cờ ({flaggedCount})
            </button>
          </div>

          {filteredQuestions.length === 0 ? (
            <p className="ux-nav-empty">
              Không có câu hỏi nào trong mục lọc này.
            </p>
          ) : (
            <div className="exam-question-grid">
              {filteredQuestions.map(({ question, index }) => {
                const answered = question.selectedOptionId !== null
                const incorrect = question.isCorrect === false
                const flagged = flaggedSet.has(question.id)
                const isActive = layoutMode === 'focus' && safeIndex === index

                return (
                  <button
                    key={question.id}
                    type="button"
                    className={[
                      'exam-question-number',
                      'ux-q-grid-btn',
                      answered && !incorrect ? 'answered' : '',
                      incorrect ? 'incorrect' : '',
                      isActive ? 'active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-label={`Câu ${index + 1}${
                      incorrect
                        ? ', trả lời sai'
                        : answered
                          ? ', trả lời đúng'
                          : ', chưa trả lời'
                    }${flagged ? ', đã gắn cờ' : ''}`}
                    onClick={() => jumpToQuestion(index, question.id)}
                  >
                    {index + 1}
                    {flagged && (
                      <span className="ux-grid-flag-dot" aria-hidden="true" />
                    )}
                  </button>
                )
              })}
            </div>
          )}

          <div className="exam-navigation-legend">
            <span>
              <i className="legend-swatch answered" /> Đúng
            </span>
            <span>
              <i className="legend-swatch ux-swatch-wrong" /> Sai
            </span>
            <span>
              <i className="legend-swatch" /> Chưa làm
            </span>
            <span>
              <i className="legend-swatch ux-swatch-flag" /> Gắn cờ
            </span>
          </div>

          {!submitted && (
            <button
              type="button"
              className="practice-submit-button ux-nav-submit-btn"
              disabled={submitting || savingQuestionIds.size > 0}
              onClick={() => setConfirmOpen(true)}
            >
              {submitting ? 'Đang nộp bài...' : 'Kết thúc ôn tập'}
            </button>
          )}
        </aside>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Kết thúc bài ôn tập?"
        description="Hệ thống sẽ tổng hợp kết quả và lưu vào lịch sử làm bài của bạn."
        confirmLabel="Kết thúc & Xem kết quả"
        cancelLabel="Ôn tiếp"
        loading={submitting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void handleConfirmSubmit()}
      >
        <div className="ux-submit-summary-grid">
          <div className="ux-submit-stat is-done">
            <strong>{correctCount}</strong>
            <span>Đúng</span>
          </div>
          <div className="ux-submit-stat is-blank">
            <strong>{wrongCount}</strong>
            <span>Sai</span>
          </div>
          <div className="ux-submit-stat is-flag">
            <strong>{unansweredCount}</strong>
            <span>Chưa làm</span>
          </div>
        </div>
      </ConfirmDialog>
    </section>
  )
}
