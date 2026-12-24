import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ApiError } from '../api/client'
import { statsApi } from '../api/stats'
import { subjectsApi } from '../api/subjects'
import type {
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

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
    }

    return error.message
  }

  return 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.'
}

export default function StatsPage() {
  // Bộ lọc và trang của danh sách câu hay sai nằm trên URL
  // (vd: /stats?subjectId=5&topic=IP), giống trang lịch sử làm bài.
  const [searchParams, setSearchParams] = useSearchParams()

  const subjectId = toPositiveInt(searchParams.get('subjectId'))
  const topicParam = searchParams.get('topic')
  const topic = topicParam && topicParam.length <= 100 ? topicParam : undefined
  const sort =
    pickOption(searchParams.get('sort'), SORT_LABELS) ?? '-wrongCount'
  const page = toPositiveInt(searchParams.get('page')) ?? 1

  const [subjects, setSubjects] = useState<Subject[]>([])

  const [overview, setOverview] = useState<StatsOverview | null>(null)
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

  // Tổng quan và bảng theo chủ đề
  useEffect(() => {
    let active = true

    async function loadOverview() {
      setOverviewLoading(true)
      setOverviewError('')
      setSubjectNotFound(false)

      try {
        const response = await statsApi.getOverview({ subjectId })

        if (!active) return

        setOverview(response.data)
      } catch (err) {
        if (!active) return

        setOverview(null)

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

        // Trang trên URL vượt quá số trang thật thì chuyển về trang cuối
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

  // replace: đổi bộ lọc không tạo thêm mục trong lịch sử trình duyệt
  function updateParams(changes: Record<string, string | undefined>) {
    setSearchParams((current) => withChanges(current, changes), {
      replace: true,
    })
  }

  // Đổi môn thì bỏ chủ đề đang chọn, vì chủ đề có thể không thuộc môn mới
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

  // Chủ đề cho ô lọc lấy từ bảng theo chủ đề (cùng môn đang lọc)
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
          <p>Kết quả các lượt đã nộp và những câu bạn hay làm sai.</p>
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
        <p role="status">Đang tải thống kê...</p>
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
                              <button
                                type="button"
                                className="stats-action"
                                onClick={() => showTopic(item.topic as string)}
                              >
                                Xem câu sai
                              </button>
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
              <p role="status">Đang tải danh sách câu hay sai...</p>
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
                    to={
                      subjectId
                        ? `/exams/ai?mode=review&subjectId=${subjectId}`
                        : '/exams/ai?mode=review'
                    }
                    className="stats-review-button"
                  >
                    Ôn tập lại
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
