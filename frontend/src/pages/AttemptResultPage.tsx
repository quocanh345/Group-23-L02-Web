import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { ArrowLeft, RotateCcw, Sparkles } from 'lucide-react'
import { aiApi, type SavedAiSolution } from '../api/ai'
import { attemptsApi } from '../api/attempts'
import type { AttemptDetails } from '../api/types'
import AiExplainBox from '../components/AiExplainBox'
import QuestionImages from '../components/QuestionImages'

type ReviewFilter = 'all' | 'wrong' | 'correct'

const PAGE_SIZE = 5

const scoreFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })

function formatDuration(startedAt: string, submittedAt: string | null): string {
  if (!submittedAt) return '—'
  const totalSec = Math.max(
    0,
    Math.round(
      (new Date(submittedAt).getTime() - new Date(startedAt).getTime()) / 1000,
    ),
  )
  const hours = Math.floor(totalSec / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60
  if (hours > 0) return `${hours}g ${minutes}p ${seconds}s`
  if (minutes > 0) return `${minutes} phút ${seconds} giây`
  return `${seconds} giây`
}

export default function AttemptResultPage() {
  const { state } = useLocation()
  const historySearch =
    typeof state?.historySearch === 'string' ? state.historySearch : ''
  const { id } = useParams<{ id: string }>()

  const validId =
    !!id && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id))

  const attemptId = validId ? Number(id) : null

  const [attempt, setAttempt] = useState<AttemptDetails | null>(null)
  const [savedSolutions, setSavedSolutions] = useState<
    Record<number, SavedAiSolution>
  >({})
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
      setSavedSolutions({})

      try {
        const response = await attemptsApi.getById(attemptId!)

        if (cancelled) return

        setAttempt(response.data)

        // Tải sẵn các lời giải AI đã lưu trong cache (không trừ quota)
        if (response.data.status === 'submitted') {
          aiApi
            .getSavedSolutions(response.data.set.id)
            .then((solResponse) => {
              if (cancelled) return
              const map: Record<number, SavedAiSolution> = {}
              for (const item of solResponse.data.results) {
                map[item.questionId] = item
              }
              setSavedSolutions(map)
            })
            .catch(() => {
              // Không cản trở xem kết quả nếu lỗi đọc cache AI
            })
        }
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
    return (
      <section className="attempt-result-page" role="status">
        <div className="ux-skeleton-card">
          <div className="ux-skeleton-line w-60" />
          <div className="ux-skeleton-line w-100" />
          <div className="ux-skeleton-line w-75" />
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section className="attempt-result-page">
        <p role="alert" className="status-error">
          {error}
        </p>
        <button
          type="button"
          className="ux-btn-secondary"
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
        <Link to={`/attempts/${attempt.id}`} className="ux-btn-primary">
          Tiếp tục làm bài
        </Link>
      </section>
    )
  }

  const questions = [...attempt.questions].sort(
    (a, b) => a.position - b.position,
  )

  const wrongQuestions = questions.filter(
    (question) => question.isCorrect !== true,
  )
  const correctQuestions = questions.filter(
    (question) => question.isCorrect === true,
  )

  const displayedQuestions =
    filter === 'wrong'
      ? wrongQuestions
      : filter === 'correct'
        ? correctQuestions
        : questions

  const totalPages = Math.max(
    1,
    Math.ceil(displayedQuestions.length / PAGE_SIZE),
  )

  const safePage = Math.min(currentPage, totalPages)

  const paginatedQuestions = displayedQuestions.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  )

  const correctTotal = attempt.correctCount ?? correctQuestions.length
  const accuracyPercent =
    attempt.totalQuestions > 0
      ? Math.round((correctTotal / attempt.totalQuestions) * 100)
      : 0
  const ringRadius = 46
  const ringCircumference = 2 * Math.PI * ringRadius

  return (
    <section className="attempt-result-page">
      <div className="ux-result-top-nav">
        <Link
          to={{ pathname: '/history', search: historySearch }}
          className="ux-back-link"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Về lịch sử làm bài</span>
        </Link>
      </div>

      <header className="attempt-result-header ux-result-hero">
        <div className="ux-result-hero-left">
          <div className="ux-result-ring" aria-hidden="true">
            <svg viewBox="0 0 108 108">
              <circle
                className="home-score-track"
                cx="54"
                cy="54"
                r={ringRadius}
              />
              <circle
                className="home-score-value"
                cx="54"
                cy="54"
                r={ringRadius}
                strokeDasharray={ringCircumference}
                strokeDashoffset={
                  ringCircumference * (1 - accuracyPercent / 100)
                }
              />
            </svg>
            <div className="ux-result-ring-label">
              <strong>
                {attempt.score !== null
                  ? scoreFormat.format(attempt.score)
                  : '—'}
              </strong>
              <span>/10</span>
            </div>
          </div>

          <div>
            <div className="ux-result-badges">
              <span className="attempt-result-status">Đã nộp bài</span>
              <span className="ux-pill ux-pill-neutral">
                {attempt.mode === 'practice' ? 'Ôn tập' : 'Thi thử'}
              </span>
            </div>
            <h1>{attempt.set.title}</h1>
            <p>
              Đúng <strong>{correctTotal}</strong>/{attempt.totalQuestions} câu
              ({accuracyPercent}%) • Thời gian:{' '}
              <strong>
                {formatDuration(attempt.startedAt, attempt.submittedAt)}
              </strong>
            </p>
          </div>
        </div>

        <div className="ux-result-actions">
          {wrongQuestions.length > 0 && (
            <Link
              to={`/exams/ai?mode=review&subjectId=${attempt.set.subjectId}`}
              className="ux-btn-primary"
            >
              <Sparkles size={16} aria-hidden="true" />
              <span>Ôn lại câu sai ({wrongQuestions.length})</span>
            </Link>
          )}

          <Link
            to={`/exams/start?subjectId=${attempt.set.subjectId}&setId=${attempt.set.id}`}
            className="ux-btn-secondary"
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>Làm lại đề</span>
          </Link>
        </div>
      </header>

      <div className="attempt-result-summary">
        <div className="attempt-result-stat">
          <span>Điểm số</span>
          <strong>
            {attempt.score !== null ? scoreFormat.format(attempt.score) : '—'}
            /10
          </strong>
        </div>

        <div className="attempt-result-stat">
          <span>Số câu đúng</span>
          <strong>
            {correctTotal}/{attempt.totalQuestions}
          </strong>
        </div>

        <div className="attempt-result-stat">
          <span>Câu sai / chưa làm</span>
          <strong>{wrongQuestions.length}</strong>
        </div>
      </div>

      <div className="attempt-result-review">
        <div className="attempt-result-review-heading">
          <h2>Xem lại bài làm &amp; Trợ lý AI</h2>
          <p>
            So sánh đáp án của bạn với đáp án đúng và bấm{' '}
            <strong>&ldquo;Hỏi AI giải thích&rdquo;</strong> ngay trên từng câu
            nếu cần phân tích sâu hơn.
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

          <button
            type="button"
            aria-pressed={filter === 'correct'}
            className={filter === 'correct' ? 'active' : ''}
            onClick={() => handleFilterChange('correct')}
          >
            Câu đúng ({correctQuestions.length})
          </button>
        </div>

        {displayedQuestions.length === 0 ? (
          <div className="attempt-result-empty">
            <h3>
              {filter === 'wrong'
                ? 'Không có câu sai hoặc chưa làm!'
                : 'Không có câu hỏi nào khớp bộ lọc này.'}
            </h3>
            <p>
              {filter === 'wrong'
                ? 'Xuất sắc! Bạn đã trả lời đúng toàn bộ câu hỏi.'
                : 'Hãy chọn bộ lọc khác để xem lại bài làm.'}
            </p>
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
                const sortedOptions = question.options
                  .slice()
                  .sort((a, b) => a.position - b.position)
                const correctOption = sortedOptions.find(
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
                      {sortedOptions.map((option, optIdx) => {
                        const selected = option.id === question.selectedOptionId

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
                              {String.fromCharCode(65 + optIdx)}.{' '}
                              {option.content}
                            </span>

                            {correct && <span>✓ Đáp án đúng</span>}
                            {selected && !correct && <span>✗ Bạn chọn</span>}
                          </div>
                        )
                      })}
                    </div>

                    <details
                      className="attempt-result-details"
                      open={!isCorrect}
                    >
                      <summary>Chi tiết &amp; Giải thích</summary>

                      <div className="attempt-result-details-content">
                        <p>
                          <strong>Đáp án đúng: </strong>
                          {correctOption
                            ? correctOption.content
                            : 'Chưa có dữ liệu'}
                        </p>

                        {question.explanation && (
                          <p>
                            <strong>Giải thích sẵn có: </strong>
                            {question.explanation}
                          </p>
                        )}

                        <AiExplainBox
                          questionId={question.id}
                          options={sortedOptions}
                          initialSolution={savedSolutions[question.id] ?? null}
                          hasOfficialExplanation={Boolean(
                            question.explanation?.trim(),
                          )}
                        />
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
