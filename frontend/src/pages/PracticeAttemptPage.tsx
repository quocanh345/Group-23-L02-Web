import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { attemptsApi } from '../api/attempts'
import type { AttemptDetails } from '../api/types'

export default function PracticeAttemptPage() {
  const { id } = useParams<{ id: string }>()
  const attemptId = Number(id)
  const navigate = useNavigate()

  const [attempt, setAttempt] = useState<AttemptDetails | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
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
        setError('')
      })
      .catch((err: unknown) => {
        if (!active) return

        setError(
          err instanceof Error ? err.message : 'Không thể tải bài ôn tập.',
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [attemptId])

  async function handleSelectAnswer(questionId: number, optionId: number) {
    if (!attempt || saving || attempt.status !== 'in_progress') {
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
                  ...response.data,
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

  async function handleSubmit() {
    if (!attempt || submitting || saving) return

    const confirmed = window.confirm('Bạn có chắc muốn kết thúc bài ôn tập?')

    if (!confirmed) return

    setSubmitting(true)
    setError('')

    try {
      const response = await attemptsApi.submit(attempt.id)

      if (response.data.status === 'submitted') {
        navigate(`/attempts/${response.data.id}/result`, {
          replace: true,
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể nộp bài ôn tập.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!id || !/^[1-9]\d*$/.test(id)) {
    return <p role="alert">Mã lượt làm bài không hợp lệ.</p>
  }

  if (loading) {
    return <p role="status">Đang tải bài ôn tập...</p>
  }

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

  const questions = [...attempt.questions].sort(
    (a, b) => a.position - b.position,
  )

  const question = questions[currentIndex]
  const submitted = attempt.status === 'submitted'

  if (!question) {
    return <p role="alert">Bài ôn tập không có câu hỏi.</p>
  }

  const answeredCount = questions.filter(
    (item) => item.selectedOptionId !== null,
  ).length

  return (
    <section className="practice-page">
      <Link to="/exams/start">← Quay lại chọn chế độ</Link>

      <header className="practice-heading">
        <div>
          <h1>{attempt.set.title}</h1>
          <p>Chế độ ôn tập</p>
        </div>

        <span>
          Câu {currentIndex + 1} / {questions.length}
        </span>
      </header>

      <div className="practice-progress">
        <div
          className="practice-progress-fill"
          style={{
            width: `${(answeredCount / questions.length) * 100}%`,
          }}
        />
      </div>

      <p>
        Đã trả lời {answeredCount}/{questions.length} câu
      </p>

      <article className="practice-question-card">
        <h2>
          Câu {currentIndex + 1}: {question.content}
        </h2>

        <p>Độ khó: {question.difficulty}</p>

        {question.topic && <p>Chủ đề: {question.topic}</p>}

        <div className="practice-options">
          {[...question.options]
            .sort((a, b) => a.position - b.position)
            .map((option) => {
              const selected = question.selectedOptionId === option.id

              const correct = question.correctOptionId === option.id

              return (
                <button
                  key={option.id}
                  type="button"
                  className={[
                    'practice-option',
                    selected ? 'selected' : '',
                    correct ? 'correct' : '',
                    selected && question.isCorrect === false ? 'incorrect' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  disabled={
                    saving || submitted || question.isCorrect !== undefined
                  }
                  aria-pressed={selected}
                  onClick={() =>
                    void handleSelectAnswer(question.id, option.id)
                  }
                >
                  <span>{option.position}. </span>
                  {option.content}
                </button>
              )
            })}
        </div>

        {question.isCorrect !== undefined && (
          <div className="practice-feedback" role="status">
            <strong>
              {question.isCorrect ? '✓ Chính xác!' : '✗ Chưa chính xác'}
            </strong>

            {question.explanation && <p>Giải thích: {question.explanation}</p>}
          </div>
        )}
      </article>

      {error && (
        <p className="status-error" role="alert">
          {error}
        </p>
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

      {submitted ? (
        <div className="practice-result" role="status">
          <h2>Đã hoàn thành bài ôn tập!</h2>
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
          onClick={() => void handleSubmit()}
        >
          {submitting ? 'Đang nộp bài...' : 'Kết thúc ôn tập'}
        </button>
      )}
    </section>
  )
}
