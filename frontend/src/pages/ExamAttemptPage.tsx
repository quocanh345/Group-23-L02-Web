import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { attemptsApi } from '../api/attempts'
import type { AttemptDetails } from '../api/types'
import { ApiError } from '../api/client'

function formatTime(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainingSeconds = seconds % 60

  return [hours, minutes, remainingSeconds]
    .map((value) => String(value).padStart(2, '0'))
    .join(':')
}

export default function ExamAttemptPage() {
  const { id } = useParams<{ id: string }>()
  const attemptId = Number(id)
  const navigate = useNavigate()

  const [attempt, setAttempt] = useState<AttemptDetails | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // Chặn nhiều yêu cầu nộp chạy đồng thời.
  const submitInFlightRef = useRef(false)
  // Mỗi lượt thi chỉ tự động kích hoạt nộp một lần.
  // Nếu thất bại, người dùng có thể bấm thử lại.
  const autoSubmitTriedRef = useRef<number | null>(null)
  const [deadline, setDeadline] = useState<number | null>(null)
  const [now, setNow] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!Number.isSafeInteger(attemptId) || attemptId <= 0) {
      return
    }

    let active = true

    attemptsApi
      .getById(attemptId)
      .then((response) => {
        if (!active) return

        setAttempt(response.data)

        if (
          response.data.status === 'in_progress' &&
          response.data.remainingSec !== null
        ) {
          const currentTime = Date.now()

          setNow(currentTime)
          setDeadline(currentTime + response.data.remainingSec * 1000)
        }

        setError('')
      })
      .catch((err: unknown) => {
        if (!active) return

        setError(err instanceof Error ? err.message : 'Không thể tải bài thi.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [attemptId])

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

  if (!id || !/^[1-9]\d*$/.test(id)) {
    return <p role="alert">Mã lượt làm bài không hợp lệ.</p>
  }

  if (loading) {
    return <p role="status">Đang tải bài thi...</p>
  }

  if (!attempt) {
    return <p role="alert">{error || 'Không tìm thấy lượt làm bài.'}</p>
  }

  if (attempt.mode !== 'exam') {
    return <p role="alert">Lượt làm bài này không thuộc chế độ thi thử.</p>
  }

  const questions = [...attempt.questions].sort(
    (a, b) => a.position - b.position,
  )

  const answeredCount = questions.filter(
    (question) => question.selectedOptionId !== null,
  ).length

  const remainingSec =
    deadline === null || now === null
      ? 0
      : Math.max(0, Math.ceil((deadline - now) / 1000))

  return (
    <section className="practice-page">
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

      {questions[currentIndex] && (
        <article className="practice-question-card">
          <h2>
            Câu {currentIndex + 1}: {questions[currentIndex].content}
          </h2>

          <div className="practice-options">
            {[...questions[currentIndex].options]
              .sort((a, b) => a.position - b.position)
              .map((option) => {
                const selected =
                  questions[currentIndex].selectedOptionId === option.id

                return (
                  <button
                    key={option.id}
                    type="button"
                    className={['practice-option', selected ? 'selected' : '']
                      .filter(Boolean)
                      .join(' ')}
                    aria-pressed={selected}
                    disabled={
                      saving ||
                      attempt.status === 'submitted' ||
                      remainingSec === 0
                    }
                    onClick={() =>
                      void handleSelectAnswer(
                        questions[currentIndex].id,
                        option.id,
                      )
                    }
                  >
                    {option.position}. {option.content}
                  </button>
                )
              })}
          </div>
        </article>
      )}

      <div className="practice-actions">
        <button
          type="button"
          disabled={currentIndex === 0 || saving}
          onClick={() => setCurrentIndex((value) => value - 1)}
        >
          ← Câu trước
        </button>

        <button
          type="button"
          disabled={currentIndex === questions.length - 1 || saving}
          onClick={() => setCurrentIndex((value) => value + 1)}
        >
          Câu sau →
        </button>
      </div>

      <div className="exam-navigation">
        <h3>Danh sách câu hỏi</h3>

        <div className="exam-question-grid">
          {questions.map((question, index) => {
            const answered = question.selectedOptionId !== null
            const active = currentIndex === index

            return (
              <button
                key={question.id}
                type="button"
                className={[
                  'exam-question-number',
                  answered ? 'answered' : '',
                  active ? 'active' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-label={`Câu ${index + 1}${answered ? ', đã trả lời' : ', chưa trả lời'}`}
                aria-current={active ? 'step' : undefined}
                onClick={() => setCurrentIndex(index)}
              >
                {index + 1}
              </button>
            )
          })}
        </div>

        {attempt.status === 'submitted' ? (
          <div className="practice-result" role="status">
            <h2>Đã hoàn thành bài thi thử!</h2>
            <p>
              Số câu đúng: {attempt.correctCount}/{attempt.totalQuestions}
            </p>
            <p>Điểm: {attempt.score ?? 0}/10</p>
          </div>
        ) : (
          <button
            type="button"
            className="practice-submit-button"
            disabled={submitting || saving}
            onClick={() => void submitExam(remainingSec === 0)}
          >
            {submitting
              ? 'Đang nộp bài...'
              : remainingSec === 0
                ? 'Thử nộp lại'
                : 'Nộp bài thi'}
          </button>
        )}

        <p>
          Đã trả lời{' '}
          <strong>
            {answeredCount}/{questions.length}
          </strong>{' '}
          câu
        </p>

        <div className="exam-navigation-legend">
          <span>Đang xem</span>
          <span>Đã trả lời</span>
          <span>Chưa trả lời</span>
        </div>
      </div>

      {error && <p role="alert">{error}</p>}
    </section>
  )
}
