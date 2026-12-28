import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Sparkles, TrendingDown, TrendingUp } from 'lucide-react'
import { attemptsApi } from '../api/attempts'
import { ApiError } from '../api/client'
import { statsApi } from '../api/stats'
import { subjectsApi } from '../api/subjects'
import type {
  AttemptSummary,
  Difficulty,
  StatsOverview,
  Subject,
  WrongQuestionStat,
} from '../api/types'
import { pickOption, toPositiveInt, withChanges } from '../utils/searchParams'

const PAGE_SIZE = 10

type WrongListSort = '-wrongCount' | '-wrongRate' | '-lastWrongAt'

const SORT_LABELS: Record<WrongListSort, string> = {
  '-wrongCount': 'Sai nhiều lần nhất',
  '-wrongRate': 'Tỉ lệ sai cao nhất',
  '-lastWrongAt': 'Sai gần đây nhất',
}

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: 'Dễ',
  medium: 'Trung bình',
  hard: 'Khó',
}

// Tỉ lệ từ API nằm trong khoảng 0–1, đã làm tròn 2 chữ số
function formatPercent(rate: number): string {
  return `${Math.round(rate * 100)}%`
}

function formatScore(score: number): string {
  return `${score.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}/10`
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

function formatShortDate(value: string): string {
  return new Date(value).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
  })
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    }

    return error.message
  }

  return 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.'
}

function ScoreTrendChart({ attempts }: { attempts: AttemptSummary[] }) {
  const scored = [...attempts]
    .filter((item) => item.score !== null)
    .reverse()
    .slice(-10)

  if (scored.length < 2) return null

  const width = 640
  const height = 180
  const padX = 36
  const padTop = 26
  const padBottom = 34
  const plotW = width - padX * 2
  const plotH = height - padTop - padBottom

  const points = scored.map((item, idx) => {
    const score = item.score ?? 0
    const x =
      scored.length === 1
        ? padX + plotW / 2
        : padX + (idx / (scored.length - 1)) * plotW
    const y = padTop + plotH - (Math.min(10, Math.max(0, score)) / 10) * plotH
    return {
      x,
      y,
      score,
      label: formatShortDate(item.submittedAt ?? item.startedAt),
      title: item.set.title,
      id: item.id,
    }
  })

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ')
  const area = `${points[0].x},${padTop + plotH} ${polyline} ${points[points.length - 1].x},${padTop + plotH}`

  const firstScore = points[0].score
  const lastScore = points[points.length - 1].score
  const delta = Math.round((lastScore - firstScore) * 100) / 100

  return (
    <section className="stats-panel ux-trend-panel">
      <div className="ux-trend-header">
        <div>
          <h2>Xu hướng điểm {scored.length} lượt gần nhất</h2>
          <p className="stats-hint">
            Theo dõi sự tiến bộ qua từng lượt ôn tập và thi thử đã nộp.
          </p>
        </div>

        <span
          className={
            delta > 0
              ? 'ux-trend-pill is-up'
              : delta < 0
                ? 'ux-trend-pill is-down'
                : 'ux-trend-pill'
          }
        >
          {delta > 0 ? (
            <>
              <TrendingUp size={15} aria-hidden="true" />
              <span>
                +{delta.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}{' '}
                điểm
              </span>
            </>
          ) : delta < 0 ? (
            <>
              <TrendingDown size={15} aria-hidden="true" />
              <span>
                {delta.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}{' '}
                điểm
              </span>
            </>
          ) : (
            <span>Ổn định</span>
          )}
        </span>
      </div>

      <div className="ux-trend-svg-wrap">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="ux-trend-svg"
          role="img"
          aria-label="Biểu đồ xu hướng điểm gần đây"
        >
          {[0, 5, 10].map((tick) => {
            const y = padTop + plotH - (tick / 10) * plotH
            return (
              <g key={tick}>
                <line
                  x1={padX}
                  y1={y}
                  x2={width - padX}
                  y2={y}
                  className="ux-trend-gridline"
                />
                <text x={padX - 10} y={y + 4} className="ux-trend-axis-label">
                  {tick}
                </text>
              </g>
            )
          })}

          <polygon points={area} className="ux-trend-area" />
          <polyline points={polyline} className="ux-trend-line" />

          {points.map((point) => (
            <g key={point.id}>
              <circle cx={point.x} cy={point.y} r="5" className="ux-trend-dot">
                <title>
                  {point.title}: {point.score}/10 ({point.label})
                </title>
              </circle>
              <text
                x={point.x}
                y={point.y - 11}
                textAnchor="middle"
                className="ux-trend-value"
              >
                {point.score.toLocaleString('vi-VN', {
                  maximumFractionDigits: 1,
                })}
              </text>
              <text
                x={point.x}
                y={height - 10}
                textAnchor="middle"
                className="ux-trend-date"
              >
                {point.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </section>
  )
}

export default function StatsPage() {
  // Bộ lọc và trang của danh sách câu hay sai nằm trên URL
  const [searchParams, setSearchParams] = useSearchParams()

  const subjectId = toPositiveInt(searchParams.get('subjectId'))
  const topicParam = searchParams.get('topic')
  const topic = topicParam && topicParam.length <= 100 ? topicParam : undefined
  const sort =
    pickOption(searchParams.get('sort'), SORT_LABELS) ?? '-wrongCount'
  const page = toPositiveInt(searchParams.get('page')) ?? 1

  const [subjects, setSubjects] = useState<Subject[]>([])

  const [overview, setOverview] = useState<StatsOverview | null>(null)
  const [recentAttempts, setRecentAttempts] = useState<AttemptSummary[]>([])
  const [overviewLoading, setOverviewLoading] = useState(true)
  const [overviewError, setOverviewError] = useState('')
  const [subjectNotFound, setSubjectNotFound] = useState(false)

  const [questions, setQuestions] = useState<WrongQuestionStat[]>([])
  const [total, setTotal] = useState(0)
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState('')

  const [reloadKey, setReloadKey] = useState(0)

  // Danh sách môn cho ô lọc. Lỗi thì ô lọc chỉ còn "Tất cả môn".
  useEffect(() => {
    let active = true

    subjectsApi
      .getAll({ page: 1, pageSize: 100, sort: 'name' })
      .then((response) => {
        if (active) setSubjects(response.data)
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [])

  // Tổng quan, bảng theo chủ đề và xu hướng điểm gần đây
  useEffect(() => {
    let active = true

    async function loadOverview() {
      setOverviewLoading(true)
      setOverviewError('')
      setSubjectNotFound(false)

      try {
        const [overviewRes, attemptsRes] = await Promise.all([
          statsApi.getOverview({ subjectId }),
          attemptsApi
            .list({
              status: 'submitted',
              subjectId,
              page: 1,
              pageSize: 10,
              sort: '-startedAt',
            })
            .catch(() => null),
        ])

        if (!active) return

        setOverview(overviewRes.data)
        setRecentAttempts(attemptsRes?.data ?? [])
      } catch (err) {
        if (!active) return

        setOverview(null)
        setRecentAttempts([])

        if (err instanceof ApiError && err.status === 404) {
          setSubjectNotFound(true)
        } else {
          setOverviewError(getErrorMessage(err))
        }
      } finally {
        if (active) setOverviewLoading(false)
      }
    }

    void loadOverview()

    return () => {
      active = false
    }
  }, [subjectId, reloadKey])

  // Danh sách câu hay sai
  useEffect(() => {
    let active = true

    async function loadWrongQuestions() {
      setListLoading(true)
      setListError('')

      try {
        const response = await statsApi.getWrongQuestions({
          page,
          pageSize: PAGE_SIZE,
          subjectId,
          topic,
          sort,
        })

        if (!active) return

        const lastPage = Math.max(1, Math.ceil(response.meta.total / PAGE_SIZE))

        if (page > lastPage) {
          setSearchParams(
            (current) =>
              withChanges(current, {
                page: lastPage > 1 ? String(lastPage) : undefined,
              }),
            { replace: true },
          )
          return
        }

        setQuestions(response.data)
        setTotal(response.meta.total)
        setListLoading(false)
      } catch (err) {
        if (!active) return

        setQuestions([])
        setTotal(0)
        setListError(getErrorMessage(err))
        setListLoading(false)
      }
    }

    void loadWrongQuestions()

    return () => {
      active = false
    }
  }, [subjectId, topic, sort, page, reloadKey, setSearchParams])

  function updateParams(changes: Record<string, string | undefined>) {
    setSearchParams((current) => withChanges(current, changes), {
      replace: true,
    })
  }

  function changeSubject(value: string) {
    updateParams({
      subjectId: value || undefined,
      topic: undefined,
      page: undefined,
    })
  }

  function changeTopic(value: string) {
    updateParams({ topic: value || undefined, page: undefined })
  }

  function changeSort(value: string) {
    updateParams({ sort: value, page: undefined })
  }

  function goToPage(nextPage: number) {
    updateParams({ page: nextPage > 1 ? String(nextPage) : undefined })
  }

  function showTopic(value: string) {
    changeTopic(value)
    document
      .getElementById('wrong-questions')
      ?.scrollIntoView({ behavior: 'smooth' })
  }

  function reload() {
    setReloadKey((current) => current + 1)
  }

  function buildReviewLink(targetTopic?: string) {
    const query = new URLSearchParams({ mode: 'review' })
    if (subjectId) query.set('subjectId', String(subjectId))
    if (targetTopic) query.set('topic', targetTopic)
    return `/exams/ai?${query.toString()}`
  }

  const topicOptions = (overview?.byTopic ?? [])
    .map((item) => item.topic)
    .filter((item): item is string => item !== null)
    .sort((a, b) => a.localeCompare(b, 'vi'))

  if (topic && !topicOptions.includes(topic)) {
    topicOptions.unshift(topic)
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <section className="subjects-page stats-page">
      <header className="subjects-heading stats-heading">
        <div>
          <h1>Thống kê</h1>
          <p>
            Kết quả các lượt đã nộp, xu hướng điểm và những câu hay làm sai.
          </p>
        </div>

        <select
          aria-label="Lọc theo môn"
          className="stats-subject-select"
          value={subjectId ?? ''}
          onChange={(event) => changeSubject(event.target.value)}
        >
          <option value="">Tất cả môn</option>
          {subjects.map((subject) => (
            <option key={subject.id} value={subject.id}>
              {subject.name}
            </option>
          ))}
        </select>
      </header>

      {overviewLoading ? (
        <div className="ux-skeleton-card" role="status">
          <div className="ux-skeleton-line w-60" />
          <div className="ux-skeleton-line w-100" />
          <div className="ux-skeleton-line w-75" />
        </div>
      ) : subjectNotFound ? (
        <div className="stats-panel stats-empty">
          <h2>Không tìm thấy môn này</h2>
          <p>Môn đã bị xóa hoặc không phải của bạn.</p>
          <button type="button" onClick={() => changeSubject('')}>
            Xem tất cả môn
          </button>
        </div>
      ) : overviewError ? (
        <div role="alert" className="status-error">
          <p>{overviewError}</p>
          <button type="button" onClick={reload}>
            Thử lại
          </button>
        </div>
      ) : overview && overview.attemptCount === 0 ? (
        <div className="stats-panel stats-empty">
          <h2>
            {subjectId
              ? 'Môn này chưa có lượt làm bài nào đã nộp'
              : 'Bạn chưa có lượt làm bài nào đã nộp'}
          </h2>
          <p>
            Hãy làm và nộp một đề ôn tập hoặc thi thử. Kết quả sẽ được thống kê
            ở đây.
          </p>
          <Link to="/exams/start">Bắt đầu làm bài</Link>
        </div>
      ) : overview ? (
        <>
          <div className="stats-cards">
            <div className="stats-card">
              <span>Số lượt đã nộp</span>
              <strong>{overview.attemptCount}</strong>
            </div>

            <div className="stats-card">
              <span>Điểm trung bình</span>
              <strong>
                {overview.averageScore === null
                  ? '—'
                  : formatScore(overview.averageScore)}
              </strong>
            </div>

            <div className="stats-card">
              <span>Tỉ lệ đúng</span>
              <strong>
                {overview.correctRate === null
                  ? '—'
                  : formatPercent(overview.correctRate)}
              </strong>
              <small>
                {overview.correctCount}/{overview.answeredCount} câu đúng
              </small>
            </div>
          </div>

          <ScoreTrendChart attempts={recentAttempts} />

          <section className="stats-panel">
            <h2>Theo chủ đề</h2>
            <p className="stats-hint">Chủ đề yếu nhất nằm trên cùng.</p>

            {overview.byTopic.length === 0 ? (
              <p>Chưa có câu trả lời nào để thống kê theo chủ đề.</p>
            ) : (
              <div className="stats-table-wrapper">
                <table className="stats-table">
                  <thead>
                    <tr>
                      <th>Chủ đề</th>
                      <th>Đã làm</th>
                      <th>Đúng</th>
                      <th>Tỉ lệ đúng</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>

                  <tbody>
                    {overview.byTopic.map((item) => (
                      <tr key={item.topic ?? ''}>
                        <td>
                          {item.topic ?? (
                            <em className="stats-muted">Chưa gắn chủ đề</em>
                          )}
                        </td>

                        <td>{item.answeredCount}</td>

                        <td>{item.correctCount}</td>

                        <td>
                          <div className="stats-rate">
                            <div className="stats-bar" aria-hidden="true">
                              <span
                                style={{
                                  width: formatPercent(item.correctRate),
                                }}
                              />
                            </div>
                            {formatPercent(item.correctRate)}
                          </div>
                        </td>

                        <td>
                          {item.topic !== null &&
                            item.correctCount < item.answeredCount && (
                              <div className="ux-stats-row-actions">
                                <button
                                  type="button"
                                  className="stats-action"
                                  onClick={() =>
                                    showTopic(item.topic as string)
                                  }
                                >
                                  Xem câu sai
                                </button>
                                <Link
                                  to={buildReviewLink(item.topic)}
                                  className="ux-stats-topic-review"
                                  aria-label={`Ôn chủ đề ${item.topic}`}
                                >
                                  <Sparkles size={13} aria-hidden="true" />
                                  <span>Ôn ngay</span>
                                </Link>
                              </div>
                            )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="stats-panel" id="wrong-questions">
            <h2>Câu hay sai</h2>

            <div className="stats-filters">
              <select
                aria-label="Lọc câu hay sai theo chủ đề"
                value={topic ?? ''}
                onChange={(event) => changeTopic(event.target.value)}
              >
                <option value="">Tất cả chủ đề</option>
                {topicOptions.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>

              <select
                aria-label="Sắp xếp câu hay sai"
                value={sort}
                onChange={(event) => changeSort(event.target.value)}
              >
                {Object.entries(SORT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {listError ? (
              <div role="alert" className="status-error">
                <p>{listError}</p>
                <button type="button" onClick={reload}>
                  Thử lại
                </button>
              </div>
            ) : listLoading ? (
              <div className="ux-skeleton-lines" role="status">
                <div className="ux-skeleton-line w-100" />
                <div className="ux-skeleton-line w-75" />
              </div>
            ) : questions.length === 0 ? (
              <div className="stats-empty">
                <p>
                  {topic
                    ? 'Không có câu sai nào thuộc chủ đề này.'
                    : 'Chưa có câu nào bị làm sai.'}
                </p>
                {topic && (
                  <button type="button" onClick={() => changeTopic('')}>
                    Xem tất cả chủ đề
                  </button>
                )}
              </div>
            ) : (
              <>
                <p className="stats-hint">Tổng số câu: {total}</p>

                <div className="stats-table-wrapper">
                  <table className="stats-table">
                    <thead>
                      <tr>
                        <th>Câu hỏi</th>
                        <th>Chủ đề</th>
                        <th>Độ khó</th>
                        <th>Số lần sai</th>
                        <th>Tỉ lệ sai</th>
                        <th>Sai gần nhất</th>
                      </tr>
                    </thead>

                    <tbody>
                      {questions.map((item) => (
                        <tr key={item.question.id}>
                          <td className="stats-question">
                            {item.question.content}
                          </td>

                          <td>
                            {item.question.topic ?? (
                              <span className="stats-muted">—</span>
                            )}
                          </td>

                          <td>{DIFFICULTY_LABELS[item.question.difficulty]}</td>

                          <td>
                            {item.wrongCount}/{item.answeredCount} lượt
                          </td>

                          <td>{formatPercent(item.wrongRate)}</td>

                          <td>{formatDateTime(item.lastWrongAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="subjects-pagination">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => goToPage(page - 1)}
                  >
                    Trang trước
                  </button>

                  <span>
                    Trang {page} / {totalPages}
                  </span>

                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => goToPage(page + 1)}
                  >
                    Trang sau
                  </button>
                </div>

                <div className="stats-review-actions">
                  <Link
                    to={buildReviewLink(topic)}
                    className="stats-review-button"
                  >
                    {topic ? `Ôn tập chủ đề "${topic}"` : 'Ôn tập lại câu sai'}
                  </Link>
                </div>
              </>
            )}
          </section>
        </>
      ) : null}
    </section>
  )
}
