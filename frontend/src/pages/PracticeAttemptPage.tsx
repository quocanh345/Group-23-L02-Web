import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { firstUnansweredIndex } from '../utils/attempt'
import { attemptsApi } from '../api/attempts'
import type { AttemptDetails, Difficulty } from '../api/types'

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
  // Mở lại bài đang làm thì hiện câu chưa trả lời đầu tiên
  const [currentIndex, setCurrentIndex] = useState(() =>
    firstUnansweredIndex(initialAttempt.questions),
  )
  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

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

        <p>Độ khó: {DIFFICULTY_LABELS[question.difficulty]}</p>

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
                  <span>{String.fromCharCode(64 + option.position)}. </span>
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

      <div className="exam-navigation practice-navigation">
        <h3>Danh sách câu hỏi</h3>

        <div className="exam-question-grid">
          {questions.map((item, index) => {
            const answered = item.isCorrect !== undefined
            const active = currentIndex === index
            const status = !answered
              ? 'chưa trả lời'
              : item.isCorrect
                ? 'trả lời đúng'
                : 'trả lời sai'

            return (
              <button
                key={item.id}
                type="button"
                className={[
                  'exam-question-number',
                  answered && item.isCorrect ? 'answered' : '',
                  answered && !item.isCorrect ? 'incorrect' : '',
                  active ? 'active' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-label={`Câu ${index + 1}, ${status}`}
                aria-current={active ? 'step' : undefined}
                disabled={saving}
                onClick={() => setCurrentIndex(index)}
              >
                {index + 1}
              </button>
            )
          })}
        </div>
      </div>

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
