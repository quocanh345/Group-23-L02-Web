import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { attemptsApi } from '../api/attempts'
import type { AttemptDetails, Difficulty } from '../api/types'
import AttemptLeaveGuard from '../components/AttemptLeaveGuard'
import QuestionImages from '../components/QuestionImages'

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
}

type PracticeAttemptPageProps = {
  initialAttempt: AttemptDetails
}

export default function PracticeAttemptPage({
  initialAttempt,
}: PracticeAttemptPageProps) {
  const [attempt, setAttempt] = useState(initialAttempt)

  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const didAutoScrollRef = useRef(false)

  useEffect(() => {
    if (didAutoScrollRef.current) return
    didAutoScrollRef.current = true

    if (attempt.status !== 'in_progress') return

    const sortedQuestions = [...attempt.questions].sort(
      (a, b) => a.position - b.position,
    )
    const hasAnswered = sortedQuestions.some(
      (item) => item.selectedOptionId !== null,
    )
    const firstUnanswered = sortedQuestions.find(
      (item) => item.selectedOptionId === null,
    )

    if (hasAnswered && firstUnanswered) {
      document
        .getElementById(`practice-question-${firstUnanswered.id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [attempt])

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

  useEffect(() => {
    if (attempt.status === 'submitted') {
      navigate(`/attempts/${attempt.id}/result`, {
        replace: true,
      })
    }
  }, [attempt, navigate])

  async function handleSubmit() {
    if (!attempt || submitting || saving) return

    const confirmed = window.confirm('Bạn có chắc muốn kết thúc bài ôn tập?')

    if (!confirmed) return

    setSubmitting(true)
    setError('')

    try {
      const response = await attemptsApi.submit(attempt.id)

      setAttempt(response.data)
      setError('')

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

  const submitted = attempt.status === 'submitted'

  if (questions.length === 0) {
    return <p role="alert">Bài ôn tập không có câu hỏi.</p>
  }

  const answeredCount = questions.filter(
    (item) => item.selectedOptionId !== null,
  ).length

  return (
    <section className="practice-page">
      <AttemptLeaveGuard
        active={attempt.status === 'in_progress' && !submitting}
        mode="practice"
      />

      <header className="practice-heading">
        <div>
          <h1>{attempt.set.title}</h1>
          <p>Chế độ ôn tập</p>
        </div>
      </header>

      <div className="practice-progress">
        <div
          className="practice-progress-fill"
          style={{
            width: `${(answeredCount / questions.length) * 100}%`,
          }}
        />
      </div>

      {error && (
        <p className="status-error" role="alert">
          {error}
        </p>
      )}

      <div className="exam-layout">
        {/* Cột trái: Danh sách câu hỏi */}
        <main className="exam-main">
          <div className="exam-question-list">
            {questions.map((question, index) => (
              <article
                key={question.id}
                id={`practice-question-${question.id}`}
                className="practice-question-card exam-question-card"
              >
                <h2>
                  Câu {index + 1}: {question.content}
                </h2>

                <p>Độ khó: {DIFFICULTY_LABELS[question.difficulty]}</p>

                {question.topic && <p>Chủ đề: {question.topic}</p>}

                <QuestionImages
                  images={question.images}
                  questionLabel={`câu ${index + 1}`}
                />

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
                            selected && question.isCorrect === false
                              ? 'incorrect'
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          disabled={
                            saving ||
                            submitting ||
                            submitted ||
                            question.isCorrect !== undefined
                          }
                          aria-pressed={selected}
                          onClick={() =>
                            void handleSelectAnswer(question.id, option.id)
                          }
                        >
                          <span>
                            {String.fromCharCode(64 + option.position)}.{' '}
                          </span>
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

                    {question.explanation && (
                      <p>Giải thích: {question.explanation}</p>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>

          {/* Nút kết thúc nằm sau câu hỏi cuối cùng */}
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
                disabled={submitting || saving}
                onClick={() => void handleSubmit()}
              >
                {submitting ? 'Đang nộp bài...' : 'Kết thúc ôn tập'}
              </button>
            </div>
          )}
        </main>

        {/* Cột phải: Điều hướng câu hỏi */}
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
                  aria-label={`Câu ${index + 1}${
                    answered ? ', đã trả lời' : ', chưa trả lời'
                  }`}
                  onClick={() => {
                    document
                      .getElementById(`practice-question-${question.id}`)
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
