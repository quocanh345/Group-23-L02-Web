import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { attemptsApi, type AttemptSort } from '../api/attempts'
import { ApiError } from '../api/client'
import { subjectsApi } from '../api/subjects'
import type {
  AttemptMode,
  AttemptStatus,
  AttemptSummary,
  Subject,
} from '../api/types'

const PAGE_SIZE = 10

const MODE_LABELS: Record<AttemptMode, string> = {
  practice: 'Ôn tập',
  exam: 'Thi thử',
}

const STATUS_LABELS: Record<AttemptStatus, string> = {
  in_progress: 'Đang làm',
  submitted: 'Đã nộp',
}

const SORT_LABELS: Record<AttemptSort, string> = {
  '-startedAt': 'Mới nhất',
  startedAt: 'Cũ nhất',
  '-score': 'Điểm cao nhất',
  score: 'Điểm thấp nhất',
}

type FilterKey = 'subjectId' | 'mode' | 'status' | 'sort'

// Bộ lọc và trang hiện tại nằm trên URL (vd: /history?mode=exam&page=2),
// nên xem lại bài xong bấm Back vẫn về đúng trang và bộ lọc cũ.
// Giá trị lạ trên URL thì bỏ qua, để không gửi request sai lên server.
function pickOption<T extends string>(
  value: string | null,
  labels: Record<T, string>,
): T | undefined {
  return value !== null && Object.keys(labels).includes(value)
    ? (value as T)
    : undefined
}

function toPositiveInt(value: string | null): number | undefined {
  return value !== null && /^[1-9]\d{0,8}$/.test(value)
    ? Number(value)
    : undefined
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

function formatDuration(startedAt: string, submittedAt: string): string {
  const totalSec = Math.max(
    0,
    Math.round((Date.parse(submittedAt) - Date.parse(startedAt)) / 1000),
  )
  const hours = Math.floor(totalSec / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60

  if (hours > 0) return `${hours} giờ ${minutes} phút`
  if (minutes > 0) return `${minutes} phút ${seconds} giây`
  return `${seconds} giây`
}

function formatScore(score: number): string {
  return `${score.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}/10`
}

// Thi thử quá giờ mà chưa nộp vẫn có status "in_progress" (xem docs/api.md),
// nên báo thêm cho người dùng biết.
function isOverdueExam(attempt: AttemptSummary, now: number): boolean {
  return (
    attempt.status === 'in_progress' &&
    attempt.timeLimitSec !== null &&
    Date.parse(attempt.startedAt) + attempt.timeLimitSec * 1000 <= now
  )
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

export default function HistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams()

  const subjectId = toPositiveInt(searchParams.get('subjectId'))
  const mode = pickOption(searchParams.get('mode'), MODE_LABELS)
  const status = pickOption(searchParams.get('status'), STATUS_LABELS)
  const sort = pickOption(searchParams.get('sort'), SORT_LABELS) ?? '-startedAt'
  const page = toPositiveInt(searchParams.get('page')) ?? 1
  const hasFilter =
    subjectId !== undefined || mode !== undefined || status !== undefined

  const [subjects, setSubjects] = useState<Subject[]>([])
  const [attempts, setAttempts] = useState<AttemptSummary[]>([])
  const [total, setTotal] = useState(0)
  const [loadedAt, setLoadedAt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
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

  useEffect(() => {
    let active = true

    async function loadAttempts() {
      setLoading(true)
      setError('')

      try {
        const response = await attemptsApi.list({
          page,
          pageSize: PAGE_SIZE,
          subjectId,
          mode,
          status,
          sort,
        })

        if (!active) return

        // Trang trên URL vượt quá số trang thật thì chuyển về trang cuối
        const lastPage = Math.max(1, Math.ceil(response.meta.total / PAGE_SIZE))

        if (page > lastPage) {
          setSearchParams(
            (current) => {
              const next = new URLSearchParams(current)
              next.delete('page')
              if (lastPage > 1) next.set('page', String(lastPage))
              return next
            },
            { replace: true },
          )
          return
        }

        setAttempts(response.data)
        setTotal(response.meta.total)
        setLoadedAt(Date.now())
        setLoading(false)
      } catch (err) {
        if (!active) return

        setAttempts([])
        setTotal(0)
        setError(getErrorMessage(err))
        setLoading(false)
      }
    }

    void loadAttempts()

    return () => {
      active = false
    }
  }, [subjectId, mode, status, sort, page, reloadKey, setSearchParams])

  // replace: đổi bộ lọc không tạo thêm mục trong lịch sử trình duyệt,
  // nên bấm Back là rời trang luôn, không phải lùi qua từng lần lọc.
  function updateParams(changes: Record<string, string | undefined>) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)

        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }

        return next
      },
      { replace: true },
    )
  }

  // Đổi bộ lọc hoặc cách sắp xếp thì quay về trang 1
  function changeFilter(key: FilterKey, value: string) {
    updateParams({ [key]: value || undefined, page: undefined })
  }

  function goToPage(nextPage: number) {
    updateParams({ page: nextPage > 1 ? String(nextPage) : undefined })
  }

  function clearFilters() {
    updateParams({
      subjectId: undefined,
      mode: undefined,
      status: undefined,
      page: undefined,
    })
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <section className="subjects-page history-page">
      <header className="subjects-heading history-heading">
        <div>
          <h1>Lịch sử làm bài</h1>
          <p>Xem lại các lượt ôn tập và thi thử của bạn.</p>
        </div>
      </header>

      <div className="history-panel">
        <div className="history-filters">
          <select
            aria-label="Lọc theo môn"
            value={subjectId ?? ''}
            onChange={(event) => changeFilter('subjectId', event.target.value)}
          >
            <option value="">Tất cả môn</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo chế độ"
            value={mode ?? ''}
            onChange={(event) => changeFilter('mode', event.target.value)}
          >
            <option value="">Tất cả chế độ</option>
            <option value="practice">{MODE_LABELS.practice}</option>
            <option value="exam">{MODE_LABELS.exam}</option>
          </select>

          <select
            aria-label="Lọc theo trạng thái"
            value={status ?? ''}
            onChange={(event) => changeFilter('status', event.target.value)}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="in_progress">{STATUS_LABELS.in_progress}</option>
            <option value="submitted">{STATUS_LABELS.submitted}</option>
          </select>

          <select
            aria-label="Sắp xếp"
            value={sort}
            onChange={(event) => changeFilter('sort', event.target.value)}
          >
            {Object.entries(SORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {error && (
          <div role="alert" className="status-error">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((current) => current + 1)}
            >
              Thử lại
            </button>
          </div>
        )}

        {loading ? (
          <p role="status">Đang tải lịch sử làm bài...</p>
        ) : error ? null : attempts.length === 0 ? (
          hasFilter ? (
            <div className="history-empty">
              <h2>Không có lượt nào khớp bộ lọc</h2>
              <p>Hãy thử đổi hoặc xóa bộ lọc.</p>
              <button type="button" onClick={clearFilters}>
                Xóa bộ lọc
              </button>
            </div>
          ) : (
            <div className="history-empty">
              <h2>Bạn chưa làm bài nào</h2>
              <p>Các lượt ôn tập và thi thử sẽ hiện ở đây.</p>
              <Link to="/exams/start">Bắt đầu làm bài</Link>
            </div>
          )
        ) : (
          <>
            <p className="history-total">Tổng số lượt: {total}</p>

            <div className="history-table-wrapper">
              <table className="history-table">
                <thead>
                  <tr>
                    <th>Đề</th>
                    <th>Chế độ</th>
                    <th>Bắt đầu</th>
                    <th>Thời gian làm</th>
                    <th>Điểm</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>

                <tbody>
                  {attempts.map((attempt) => {
                    const submitted = attempt.status === 'submitted'

                    return (
                      <tr key={attempt.id}>
                        <td>
                          <strong>{attempt.set.title}</strong>
                        </td>

                        <td>{MODE_LABELS[attempt.mode]}</td>

                        <td>{formatDateTime(attempt.startedAt)}</td>

                        <td>
                          {attempt.submittedAt
                            ? formatDuration(
                                attempt.startedAt,
                                attempt.submittedAt,
                              )
                            : '—'}
                        </td>

                        <td>
                          {attempt.score === null
                            ? '—'
                            : formatScore(attempt.score)}
                        </td>

                        <td>
                          <span
                            className={
                              submitted
                                ? 'history-status is-submitted'
                                : 'history-status is-in-progress'
                            }
                          >
                            {STATUS_LABELS[attempt.status]}
                          </span>

                          {isOverdueExam(attempt, loadedAt) && (
                            <span className="history-note">Đã hết giờ</span>
                          )}
                        </td>

                        <td>
                          <Link
                            className="history-action"
                            to={
                              submitted
                                ? `/attempts/${attempt.id}/result`
                                : `/attempts/${attempt.id}`
                            }
                          >
                            {submitted ? 'Xem lại' : 'Làm tiếp'}
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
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
          </>
        )}
      </div>
    </section>
  )
}
