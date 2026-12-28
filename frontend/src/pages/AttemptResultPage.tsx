import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { attemptsApi } from '../api/attempts'
import type { AttemptDetails } from '../api/types'
import QuestionImages from '../components/QuestionImages'

type ReviewFilter = 'all' | 'wrong'

const PAGE_SIZE = 5

export default function AttemptResultPage() {
  const { id } = useParams<{ id: string }>()

  const validId =
    !!id && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id))

  const attemptId = validId ? Number(id) : null

  const [attempt, setAttempt] = useState<AttemptDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<ReviewFilter>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (attemptId === null) return

    let cancelled = false

    async function loadResult() {
      setLoading(true)
      setError('')
      setAttempt(null)

      try {
        const response = await attemptsApi.getById(attemptId!)

        if (cancelled) return

        setAttempt(response.data)
      } catch (err) {
        if (cancelled) return

        setError(
          err instanceof Error ? err.message : 'Không thể tải kết quả bài làm.',
        )
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadResult()

    return () => {
      cancelled = true
    }
  }, [attemptId, refreshKey])

  function handleFilterChange(nextFilter: ReviewFilter) {
    setFilter(nextFilter)
    setCurrentPage(1)
  }

  if (attemptId === null) {
    return <p role="alert">Mã lượt làm bài không hợp lệ.</p>
  }

  if (loading) {
    return <p role="status">Đang tải kết quả bài làm...</p>
  }

  if (error) {
    return (
      <section className="attempt-result-page">
        <p role="alert" className="status-error">
          {error}
        </p>
        <button
          type="button"
          onClick={() => setRefreshKey((value) => value + 1)}
        >
          Thử lại
        </button>
      </section>
    )
  }

  if (!attempt) {
    return <p role="alert">Không tìm thấy kết quả bài làm.</p>
  }

  if (attempt.status !== 'submitted') {
    return (
      <section className="attempt-result-page">
        <h1>Bài làm chưa được nộp</h1>
        <p>Bạn cần hoàn thành bài trước khi xem kết quả.</p>
        <Link to={`/attempts/${attempt.id}`}>Tiếp tục làm bài</Link>
      </section>
    )
  }

  const questions = [...attempt.questions].sort(
    (a, b) => a.position - b.position,
  )

  const wrongQuestions = questions.filter(
    (question) => question.isCorrect !== true,
  )

  const displayedQuestions = filter === 'wrong' ? wrongQuestions : questions

  // Phân trang sau khi lọc câu hỏi
  const totalPages = Math.max(
    1,
    Math.ceil(displayedQuestions.length / PAGE_SIZE),
  )

  const safePage = Math.min(currentPage, totalPages)

  const paginatedQuestions = displayedQuestions.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  return (
    <section className="attempt-result-page">
      <header className="attempt-result-header">
        <div>
          <h1>Kết quả bài làm</h1>
          <p>{attempt.set.title}</p>
          <p>Chế độ: {attempt.mode === 'practice' ? 'Ôn tập' : 'Thi thử'}</p>
        </div>

        <span className="attempt-result-status">Đã nộp bài</span>
      </header>

      <div className="attempt-result-summary">
        <div className="attempt-result-stat">
          <span>Điểm số</span>
          <strong>
            {attempt.score !== null
              ? attempt.score.toLocaleString('vi-VN', {
                  maximumFractionDigits: 2,
                })
              : '—'}
            /10
          </strong>
        </div>

        <div className="attempt-result-stat">
          <span>Số câu đúng</span>
          <strong>{attempt.correctCount ?? '—'}</strong>
        </div>

        <div className="attempt-result-stat">
          <span>Tổng số câu</span>
          <strong>{attempt.totalQuestions}</strong>
        </div>
      </div>

      <div className="attempt-result-review">
        <div className="attempt-result-review-heading">
          <h2>Xem lại bài làm</h2>
          <p>
            Xem đáp án đúng và mở phần Chi tiết để đọc lời giải thích của từng
            câu hỏi.
          </p>
        </div>

        <div className="attempt-result-filters" aria-label="Lọc câu hỏi">
          <button
            type="button"
            aria-pressed={filter === 'all'}
            className={filter === 'all' ? 'active' : ''}
            onClick={() => handleFilterChange('all')}
          >
            Tất cả câu ({questions.length})
          </button>

          <button
            type="button"
            aria-pressed={filter === 'wrong'}
            className={filter === 'wrong' ? 'active' : ''}
            onClick={() => handleFilterChange('wrong')}
          >
            Câu sai / chưa làm ({wrongQuestions.length})
          </button>
        </div>

        {displayedQuestions.length === 0 ? (
          <div className="attempt-result-empty">
            <h3>Không có câu sai hoặc chưa làm!</h3>
            <p>Bạn đã trả lời đúng tất cả câu hỏi.</p>
          </div>
        ) : (
          <>
            <p className="attempt-result-page-info">
              Hiển thị {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, displayedQuestions.length)} trong{' '}
              {displayedQuestions.length} câu hỏi
            </p>

            <div className="attempt-result-questions">
              {paginatedQuestions.map((question) => {
                const isUnanswered = question.selectedOptionId === null
                const isCorrect = !isUnanswered && question.isCorrect === true
                const resultClass = isUnanswered
                  ? 'result-unanswered'
                  : isCorrect
                    ? 'result-correct'
                    : 'result-wrong'

                const resultLabel = isUnanswered
                  ? 'Chưa trả lời'
                  : isCorrect
                    ? 'Chính xác'
                    : 'Chưa chính xác'
                const correctOption = question.options.find(
                  (option) => option.id === question.correctOptionId,
                )

                return (
                  <article
                    key={question.id}
                    className="attempt-result-question"
                  >
                    <div className="attempt-result-question-heading">
                      <h3>
                        Câu {question.position}: {question.content}
                      </h3>

                      <span className={resultClass}>{resultLabel}</span>
                    </div>

                    <QuestionImages
                      images={question.images}
                      questionLabel={`câu ${question.position}`}
                    />

                    <div className="attempt-result-options">
                      {question.options
                        .slice()
                        .sort((a, b) => a.position - b.position)
                        .map((option) => {
                          const selected =
                            option.id === question.selectedOptionId

                          const correct = option.id === question.correctOptionId

                          return (
                            <div
                              key={option.id}
                              className={[
                                'attempt-result-option',
                                correct ? 'correct' : '',
                                selected && !correct ? 'incorrect' : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                            >
                              <span>
                                {String.fromCharCode(64 + option.position)}.{' '}
                                {option.content}
                              </span>

                              {correct && <span>Đáp án đúng</span>}
                            </div>
                          )
                        })}
                    </div>

                    <details className="attempt-result-details">
                      <summary>Chi tiết</summary>

                      <div className="attempt-result-details-content">
                        <p>
                          <strong>Đáp án đúng: </strong>
                          {correctOption
                            ? correctOption.content
                            : 'Chưa có dữ liệu'}
                        </p>

                        <p>
                          <strong>Giải thích: </strong>
                          {question.explanation || 'Chưa có giải thích.'}
                        </p>
                      </div>
                    </details>
                  </article>
                )
              })}
            </div>

            {totalPages > 1 && (
              <nav
                className="attempt-result-pagination"
                aria-label="Phân trang câu hỏi"
              >
                <button
                  type="button"
                  disabled={safePage === 1}
                  onClick={() => setCurrentPage(safePage - 1)}
                >
                  ← Trang trước
                </button>

                <span>
                  Trang {safePage} / {totalPages}
                </span>

                <button
                  type="button"
                  disabled={safePage === totalPages}
                  onClick={() => setCurrentPage(safePage + 1)}
                >
                  Trang sau →
                </button>
              </nav>
            )}
          </>
        )}
      </div>
    </section>
  )
}
