import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  LayoutList,
  Loader2,
  Square,
} from 'lucide-react'
import { attemptsApi } from '../api/attempts'
import type { AttemptDetails, Difficulty } from '../api/types'
import { ApiError } from '../api/client'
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

type ExamNavFilter = 'all' | 'unanswered' | 'flagged'

function formatTime(seconds: number) {
  const safeSeconds = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(safeSeconds / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)
  const remainingSeconds = safeSeconds % 60

  return [hours, minutes, remainingSeconds]
    .map((value) => String(value).padStart(2, '0'))
    .join(':')
}

type ExamAttemptPageProps = {
  initialAttempt: AttemptDetails
}

export default function ExamAttemptPage({
  initialAttempt,
}: ExamAttemptPageProps) {
  const navigate = useNavigate()
  const toast = useToast()
  const [attempt, setAttempt] = useState(initialAttempt)
  const attemptId = initialAttempt.id

  const [prefs] = useState(() => loadAttemptPrefs(attemptId))
  const [layoutMode, setLayoutMode] = useState<AttemptLayoutMode>(() =>
    loadAttemptLayoutMode(),
  )
  const [currentIndex, setCurrentIndex] = useState(0)
  const [navFilter, setNavFilter] = useState<ExamNavFilter>('all')
  const [flaggedIds, setFlaggedIds] = useState<number[]>(() =>
    loadFlaggedQuestions(attemptId),
  )
  const [confirmOpen, setConfirmOpen] = useState(false)

  // Theo dõi các request lưu đáp án chạy nền (Optimistic UI, tuần tự theo từng câu)
  const [pendingSaveCount, setPendingSaveCount] = useState(0)
  const [saveError, setSaveError] = useState('')
  const latestSaveTokenRef = useRef<Map<number, number>>(new Map())
  const questionSaveChainRef = useRef<Map<number, Promise<void>>>(new Map())
  const confirmedOptionRef = useRef<Map<number, number | null>>(
    new Map(
      initialAttempt.questions.map((question) => [
        question.id,
        question.selectedOptionId,
      ]),
    ),
  )
  const pendingPromisesRef = useRef<Set<Promise<void>>>(new Set())

  const [submitting, setSubmitting] = useState(false)
  const submitInFlightRef = useRef(false)
  const autoSubmitTriedRef = useRef<number | null>(null)

  const [initialClock] = useState(() => {
    const currentTime = Date.now()

    return {
      now: currentTime,
      deadline:
        initialAttempt.status === 'in_progress' &&
        initialAttempt.remainingSec !== null
          ? currentTime + initialAttempt.remainingSec * 1000
          : null,
    }
  })

  const [deadline, setDeadline] = useState<number | null>(initialClock.deadline)
  const [now, setNow] = useState<number | null>(initialClock.now)
  const [error, setError] = useState('')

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

  const safeIndex = Math.min(currentIndex, Math.max(0, questions.length - 1))

  useEffect(() => {
    if (deadline === null) return

    const timer = window.setInterval(() => {
      setNow(Date.now())
    }, 1000)

    return () => window.clearInterval(timer)
  }, [deadline])

  useEffect(() => {
    if (!Number.isSafeInteger(attemptId) || attemptId <= 0) return

    let active = true

    async function syncTime() {
      if (document.visibilityState !== 'visible') return

      try {
        const response = await attemptsApi.getById(attemptId)

        if (!active) return

        // Giữ nguyên đáp án đang chờ lưu nếu vừa chọn trước khi đồng bộ
        for (const serverQ of response.data.questions) {
          if (!latestSaveTokenRef.current.has(serverQ.id)) {
            confirmedOptionRef.current.set(serverQ.id, serverQ.selectedOptionId)
          }
        }

        setAttempt((previous) => {
          if (pendingPromisesRef.current.size === 0) return response.data
          return {
            ...response.data,
            questions: response.data.questions.map((serverQ) => {
              const localQ = previous.questions.find((q) => q.id === serverQ.id)
              return latestSaveTokenRef.current.has(serverQ.id) && localQ
                ? { ...serverQ, selectedOptionId: localQ.selectedOptionId }
                : serverQ
            }),
          }
        })

        if (
          response.data.status === 'in_progress' &&
          response.data.remainingSec !== null
        ) {
          const currentTime = Date.now()
          setNow(currentTime)
          setDeadline(currentTime + response.data.remainingSec * 1000)
        } else {
          setDeadline(null)
        }

        setError('')
      } catch (err: unknown) {
        if (!active) return

        setError(
          err instanceof Error
            ? `Không thể đồng bộ thời gian: ${err.message}`
            : 'Không thể đồng bộ thời gian với máy chủ.',
        )
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        void syncTime()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      active = false
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [attemptId])

  useEffect(() => {
    if (attempt?.status === 'submitted') {
      navigate(`/attempts/${attempt.id}/result`, {
        replace: true,
      })
    }
  }, [attempt, navigate])

  const remainingSec =
    deadline === null || now === null
      ? 0
      : Math.max(0, Math.ceil((deadline - now) / 1000))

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
    (questionId: number, optionId: number) => {
      if (
        !attempt ||
        submitting ||
        attempt.status !== 'in_progress' ||
        deadline === null ||
        now === null ||
        deadline <= now
      ) {
        return
      }

      const previousSelection =
        attempt.questions.find((q) => q.id === questionId)?.selectedOptionId ??
        null

      if (previousSelection === optionId) {
        return
      }

      // Cập nhật giao diện tức thì (Optimistic UI)
      setAttempt((previous) => ({
        ...previous,
        questions: previous.questions.map((question) =>
          question.id === questionId
            ? { ...question, selectedOptionId: optionId }
            : question,
        ),
      }))
      setSaveError('')
      setError('')

      const token = (latestSaveTokenRef.current.get(questionId) ?? 0) + 1
      latestSaveTokenRef.current.set(questionId, token)
      setPendingSaveCount((count) => count + 1)

      const previousChain =
        questionSaveChainRef.current.get(questionId) ?? Promise.resolve()

      const savePromise = previousChain
        .catch(() => {
          // Tiếp tục chạy yêu cầu mới ngay cả khi yêu cầu trước thất bại
        })
        .then(async () => {
          // Nếu đã có thao tác chọn mới hơn cho cùng câu này đang chờ phía sau thì bỏ qua lượt trung gian
          if (latestSaveTokenRef.current.get(questionId) !== token) return

          try {
            const response = await attemptsApi.saveAnswer(attempt.id, {
              questionId,
              selectedOptionId: optionId,
            })

            confirmedOptionRef.current.set(
              questionId,
              response.data.selectedOptionId,
            )

            if (latestSaveTokenRef.current.get(questionId) !== token) return
            setAttempt((previous) => ({
              ...previous,
              questions: previous.questions.map((question) =>
                question.id === questionId
                  ? {
                      ...question,
                      selectedOptionId: response.data.selectedOptionId,
                    }
                  : question,
              ),
            }))
          } catch (err: unknown) {
            if (latestSaveTokenRef.current.get(questionId) !== token) return
            // Rollback về đáp án gần nhất đã được server xác nhận
            const fallbackOptionId =
              confirmedOptionRef.current.get(questionId) ?? null
            setAttempt((previous) => ({
              ...previous,
              questions: previous.questions.map((question) =>
                question.id === questionId
                  ? { ...question, selectedOptionId: fallbackOptionId }
                  : question,
              ),
            }))
            const message =
              err instanceof Error ? err.message : 'Không thể lưu câu trả lời.'
            setSaveError(message)
            toast.error(message)
          }
        })
        .finally(() => {
          if (latestSaveTokenRef.current.get(questionId) === token) {
            latestSaveTokenRef.current.delete(questionId)
          }
          if (questionSaveChainRef.current.get(questionId) === savePromise) {
            questionSaveChainRef.current.delete(questionId)
          }
          pendingPromisesRef.current.delete(savePromise)
          setPendingSaveCount((count) => Math.max(0, count - 1))
        })

      questionSaveChainRef.current.set(questionId, savePromise)
      pendingPromisesRef.current.add(savePromise)
    },
    [attempt, deadline, now, submitting, toast],
  )

  const submitExam = useCallback(
    async (automatic: boolean) => {
      if (
        !attempt ||
        submitInFlightRef.current ||
        attempt.status !== 'in_progress'
      ) {
        return
      }

      submitInFlightRef.current = true
      setSubmitting(true)
      setConfirmOpen(false)
      setError('')

      // Đợi các yêu cầu lưu đáp án đang chạy nền hoàn tất trước khi nộp
      if (pendingPromisesRef.current.size > 0) {
        await Promise.allSettled(Array.from(pendingPromisesRef.current))
      }

      try {
        const response = await attemptsApi.submit(attempt.id)

        if (response.data.status === 'submitted') {
          setDeadline(null)
          toast.success(
            automatic
              ? 'Hết giờ! Hệ thống đã tự động nộp bài thi của bạn.'
              : 'Đã nộp bài thi thành công!',
          )

          navigate(`/attempts/${response.data.id}/result`, {
            replace: true,
          })
        }
      } catch (err: unknown) {
        if (
          err instanceof ApiError &&
          err.code === 'ATTEMPT_ALREADY_SUBMITTED'
        ) {
          try {
            const response = await attemptsApi.getById(attempt.id)
            setAttempt(response.data)

            if (response.data.status === 'submitted') {
              setDeadline(null)
              navigate(`/attempts/${response.data.id}/result`, {
                replace: true,
              })
              return
            }
          } catch (refreshError: unknown) {
            setError(
              refreshError instanceof Error
                ? refreshError.message
                : 'Không thể kiểm tra trạng thái bài thi.',
            )
            return
          }
        }

        const message =
          err instanceof Error
            ? `Không thể nộp bài: ${err.message}`
            : 'Không thể nộp bài thi. Vui lòng thử lại.'
        setError(message)
        toast.error(message)
      } finally {
        submitInFlightRef.current = false
        setSubmitting(false)
      }
    },
    [attempt, navigate, toast],
  )

  useEffect(() => {
    if (
      !attempt ||
      attempt.status !== 'in_progress' ||
      deadline === null ||
      now === null ||
      now < deadline ||
      submitting ||
      autoSubmitTriedRef.current === attempt.id
    ) {
      return
    }

    autoSubmitTriedRef.current = attempt.id
    void submitExam(true)
  }, [attempt, deadline, now, submitting, submitExam])

  // Phím tắt cho chế độ 1 câu: A-D / 1-4 chọn đáp án, ←/→ chuyển câu, F gắn cờ
  useEffect(() => {
    if (layoutMode !== 'focus' || confirmOpen || submitting) return
    if (attempt.status !== 'in_progress' || remainingSec === 0) return

    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null
      if (
        target &&
        ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName)
      ) {
        // Cho phép mũi tên chuyển câu kể cả khi vừa bấm nút đáp án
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
        handleSelectAnswer(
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
    remainingSec,
    safeIndex,
    submitting,
  ])

  if (!attempt) {
    return <p role="alert">{error || 'Không tìm thấy lượt làm bài.'}</p>
  }

  if (attempt.mode !== 'exam') {
    return <p role="alert">Lượt làm bài này không thuộc chế độ thi thử.</p>
  }

  const answeredCount = questions.filter(
    (question) => question.selectedOptionId !== null,
  ).length
  const unansweredCount = questions.length - answeredCount
  const flaggedCount = questions.filter((q) => flaggedSet.has(q.id)).length
  const progressPercent =
    questions.length > 0
      ? Math.round((answeredCount / questions.length) * 100)
      : 0

  const timerUrgency =
    remainingSec <= 60 ? 'urgent' : remainingSec <= 300 ? 'warning' : 'normal'

  const filteredQuestions = questions
    .map((question, index) => ({ question, index }))
    .filter(({ question }) => {
      if (navFilter === 'unanswered') return question.selectedOptionId === null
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
      document.getElementById(`exam-question-${questionId}`)?.scrollIntoView({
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
        mode="exam"
      />

      <header className="ux-attempt-sticky-bar">
        <div className="ux-attempt-bar-row">
          <div className="ux-attempt-title-block">
            <h1>{attempt.set.title}</h1>
            <div className="ux-attempt-meta-line">
              <span>Chế độ thi thử</span>
              <span>•</span>
              <span>
                Đã làm {answeredCount}/{questions.length} ({progressPercent}%)
              </span>
              <span
                className={
                  saveError
                    ? 'ux-sync-pill is-error'
                    : pendingSaveCount > 0
                      ? 'ux-sync-pill is-saving'
                      : 'ux-sync-pill is-saved'
                }
                role="status"
              >
                {pendingSaveCount > 0 ? (
                  <>
                    <Loader2 size={13} className="ux-spin" aria-hidden="true" />
                    <span>Đang lưu...</span>
                  </>
                ) : saveError ? (
                  <span>Lỗi lưu đáp án</span>
                ) : (
                  <>
                    <CheckCircle2 size={13} aria-hidden="true" />
                    <span>Đã lưu tự động</span>
                  </>
                )}
              </span>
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

            <strong
              role="timer"
              className={`ux-timer-pill ux-timer-${timerUrgency}`}
            >
              <Clock size={16} aria-hidden="true" />
              <span>
                {attempt.status === 'submitted'
                  ? 'Đã nộp bài'
                  : formatTime(remainingSec)}
              </span>
            </strong>
          </div>
        </div>

        <div className="practice-progress ux-attempt-progress">
          <div
            className="practice-progress-fill"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </header>

      <div className="exam-layout">
        {/* Cột trái: Các câu hỏi */}
        <div className="exam-main">
          <div className="exam-question-list">
            {visibleEntries.map(({ question, index }) => {
              const isFlagged = flaggedSet.has(question.id)

              return (
                <article
                  key={question.id}
                  id={`exam-question-${question.id}`}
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
                      const letter = String.fromCharCode(65 + optIdx)

                      return (
                        <button
                          key={option.id}
                          type="button"
                          className={[
                            'practice-option',
                            'ux-option-btn',
                            selected ? 'selected' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          aria-pressed={selected}
                          disabled={
                            submitting ||
                            attempt.status !== 'in_progress' ||
                            remainingSec === 0
                          }
                          onClick={() =>
                            handleSelectAnswer(question.id, option.id)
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

          {error && (
            <p className="status-error" role="alert">
              {error}
            </p>
          )}

          <div className="exam-submit-footer">
            <button
              type="button"
              className="practice-submit-button"
              disabled={submitting || attempt.status === 'submitted'}
              onClick={() => {
                if (remainingSec === 0) {
                  void submitExam(true)
                } else {
                  setConfirmOpen(true)
                }
              }}
            >
              {submitting
                ? 'Đang nộp bài...'
                : remainingSec === 0
                  ? 'Thử nộp lại'
                  : 'Nộp bài thi'}
            </button>
          </div>
        </div>

        {/* Cột phải: Bản đồ câu hỏi */}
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
                const flagged = flaggedSet.has(question.id)
                const isActive = layoutMode === 'focus' && safeIndex === index

                return (
                  <button
                    key={question.id}
                    type="button"
                    className={[
                      'exam-question-number',
                      'ux-q-grid-btn',
                      answered ? 'answered' : '',
                      isActive ? 'active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-label={`Câu ${index + 1}${answered ? ', đã trả lời' : ', chưa trả lời'}${flagged ? ', đã gắn cờ' : ''}`}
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
              <i className="legend-swatch answered" /> Đã trả lời
            </span>
            <span>
              <i className="legend-swatch" /> Chưa làm
            </span>
            <span>
              <i className="legend-swatch ux-swatch-flag" /> Gắn cờ
            </span>
          </div>

          <button
            type="button"
            className="practice-submit-button ux-nav-submit-btn"
            disabled={submitting || attempt.status === 'submitted'}
            onClick={() => {
              if (remainingSec === 0) {
                void submitExam(true)
              } else {
                setConfirmOpen(true)
              }
            }}
          >
            {submitting ? 'Đang nộp bài...' : 'Nộp bài thi'}
          </button>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Xác nhận nộp bài thi thử"
        description="Kiểm tra nhanh trạng thái bài làm của bạn trước khi kết thúc."
        confirmLabel="Nộp bài ngay"
        cancelLabel="Quay lại kiểm tra"
        loading={submitting}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void submitExam(false)}
      >
        <div className="ux-submit-summary-grid">
          <div className="ux-submit-stat is-done">
            <strong>{answeredCount}</strong>
            <span>Đã trả lời</span>
          </div>
          <div className="ux-submit-stat is-blank">
            <strong>{unansweredCount}</strong>
            <span>Bỏ trống</span>
          </div>
          <div className="ux-submit-stat is-flag">
            <strong>{flaggedCount}</strong>
            <span>Gắn cờ</span>
          </div>
        </div>

        {(unansweredCount > 0 || flaggedCount > 0) && (
          <p className="ux-submit-warning">
            Bạn vẫn còn {unansweredCount} câu bỏ trống và {flaggedCount} câu
            đang gắn cờ xem lại. Sau khi nộp bài, bạn sẽ không thể chỉnh sửa đáp
            án.
          </p>
        )}
      </ConfirmDialog>
    </section>
  )
}
