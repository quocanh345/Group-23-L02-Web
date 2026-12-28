import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { attemptsApi } from '../api/attempts'
import type { AttemptDetails } from '../api/types'
import { ApiError } from '../api/client'
import AttemptLeaveGuard from '../components/AttemptLeaveGuard'
import QuestionImages from '../components/QuestionImages'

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
  const [attempt, setAttempt] = useState(initialAttempt)
  const attemptId = initialAttempt.id

  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // Chặn nhiều yêu cầu nộp chạy đồng thời.
  const submitInFlightRef = useRef(false)
  // Mỗi lượt thi chỉ tự động kích hoạt nộp một lần.
  // Nếu thất bại, người dùng có thể bấm thử lại.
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

        setAttempt(response.data)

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

  async function handleSelectAnswer(questionId: number, optionId: number) {
    if (
      !attempt ||
      saving ||
      attempt.status !== 'in_progress' ||
      deadline === null ||
      now === null ||
      deadline <= now
    ) {
      return
    }

    setSaving(true)
    setError('')

    try {
      const response = await attemptsApi.saveAnswer(attempt.id, {
        questionId,
        selectedOptionId: optionId,
      })

      setAttempt((previous) => {
        if (!previous) return previous

        return {
          ...previous,
          questions: previous.questions.map((question) =>
            question.id === questionId
              ? {
                  ...question,
                  selectedOptionId: response.data.selectedOptionId,
                }
              : question,
          ),
        }
      })
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể lưu câu trả lời.',
      )
    } finally {
      setSaving(false)
    }
  }

  const submitExam = useCallback(
    async (automatic: boolean) => {
      if (
        !attempt ||
        saving ||
        submitInFlightRef.current ||
        attempt.status !== 'in_progress'
      ) {
        return
      }

      // Chỉ yêu cầu xác nhận khi người dùng chủ động nộp sớm.
      if (!automatic) {
        const unansweredCount = attempt.questions.filter(
          (question) => question.selectedOptionId === null,
        ).length

        const message =
          unansweredCount > 0
            ? `Bạn còn ${unansweredCount} câu chưa trả lời.\nBạn có chắc muốn nộp bài?`
            : 'Bạn có chắc muốn nộp bài thi thử?'

        if (!window.confirm(message)) return
      }

      submitInFlightRef.current = true
      setSubmitting(true)
      setError('')

      try {
        const response = await attemptsApi.submit(attempt.id)

        if (response.data.status === 'submitted') {
          setDeadline(null)

          navigate(`/attempts/${response.data.id}/result`, {
            replace: true,
          })
        }
      } catch (err: unknown) {
        // Có thể bài đã được nộp bởi một request khác.
        // Tải lại trạng thái thật từ backend.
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

        setError(
          err instanceof Error
            ? `Không thể nộp bài: ${err.message}`
            : 'Không thể nộp bài thi. Vui lòng thử lại.',
        )
      } finally {
        submitInFlightRef.current = false
        setSubmitting(false)
      }
    },
    [attempt, saving, navigate],
  )

  useEffect(() => {
    if (
      !attempt ||
      attempt.status !== 'in_progress' ||
      deadline === null ||
      now === null ||
      now < deadline ||
      saving ||
      submitting ||
      autoSubmitTriedRef.current === attempt.id
    ) {
      return
    }

    // Đánh dấu trước khi gọi API để tránh tự động gửi trùng.
    autoSubmitTriedRef.current = attempt.id

    void submitExam(true)
  }, [attempt, deadline, now, saving, submitting, submitExam])

  if (!attempt) {
    return <p role="alert">{error || 'Không tìm thấy lượt làm bài.'}</p>
  }

  if (attempt.mode !== 'exam') {
    return <p role="alert">Lượt làm bài này không thuộc chế độ thi thử.</p>
  }

  const questions = [...attempt.questions].sort(
    (a, b) => a.position - b.position,
  )

  const remainingSec =
    deadline === null || now === null
      ? 0
      : Math.max(0, Math.ceil((deadline - now) / 1000))

  return (
    <section className="practice-page">
      <AttemptLeaveGuard
        active={attempt.status === 'in_progress' && !submitting}
        mode="exam"
      />
      <header className="practice-heading">
        <div>
          <h1>{attempt.set.title}</h1>
          <p>Chế độ thi thử</p>
        </div>

        <strong role="timer">
          {attempt.status === 'submitted'
            ? 'Đã nộp bài'
            : formatTime(remainingSec)}
        </strong>
      </header>

      <p>Tổng số câu hỏi: {questions.length}</p>

      <div className="exam-layout">
        {/* Cột trái: Các câu hỏi */}
        <main className="exam-main">
          <div className="exam-question-list">
            {questions.map((question, index) => (
              <article
                key={question.id}
                id={`exam-question-${question.id}`}
                className="practice-question-card exam-question-card"
              >
                <h2>
                  Câu {index + 1}: {question.content}
                </h2>

                <QuestionImages
                  images={question.images}
                  questionLabel={`câu ${index + 1}`}
                />

                <div className="practice-options">
                  {[...question.options]
                    .sort((a, b) => a.position - b.position)
                    .map((option) => {
                      const selected = question.selectedOptionId === option.id

                      return (
                        <button
                          key={option.id}
                          type="button"
                          className={[
                            'practice-option',
                            selected ? 'selected' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          aria-pressed={selected}
                          disabled={
                            saving ||
                            submitting ||
                            attempt.status !== 'in_progress' ||
                            remainingSec === 0
                          }
                          onClick={() =>
                            void handleSelectAnswer(question.id, option.id)
                          }
                        >
                          {String.fromCharCode(64 + option.position)}.{' '}
                          {option.content}
                        </button>
                      )
                    })}
                </div>
              </article>
            ))}
          </div>

          {error && (
            <p className="status-error" role="alert">
              {error}
            </p>
          )}

          <div className="exam-submit-footer">
            <button
              type="button"
              className="practice-submit-button"
              disabled={submitting || saving || attempt.status === 'submitted'}
              onClick={() => void submitExam(remainingSec === 0)}
            >
              {submitting
                ? 'Đang nộp bài...'
                : remainingSec === 0
                  ? 'Thử nộp lại'
                  : 'Nộp bài thi'}
            </button>
          </div>
        </main>

        {/* Cột phải: Danh sách câu hỏi */}
        <aside className="exam-navigation">
          <h3>Danh sách câu hỏi</h3>

          <div className="exam-question-grid">
            {questions.map((question, index) => {
              const answered = question.selectedOptionId !== null

              return (
                <button
                  key={question.id}
                  type="button"
                  className={[
                    'exam-question-number',
                    answered ? 'answered' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  aria-label={`Câu ${index + 1}${answered ? ', đã trả lời' : ', chưa trả lời'}`}
                  onClick={() => {
                    document
                      .getElementById(`exam-question-${question.id}`)
                      ?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      })
                  }}
                >
                  {index + 1}
                </button>
              )
            })}
          </div>

          <div className="exam-navigation-legend">
            <span>🟩 Đã trả lời</span>
            <span>⬜ Chưa trả lời</span>
          </div>
        </aside>
      </div>
    </section>
  )
}
