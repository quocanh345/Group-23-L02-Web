import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpDown,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Hourglass,
  ListChecks,
  SlidersHorizontal,
  Timer,
  X,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { attemptsApi, type AttemptSort } from '../api/attempts'
import { ApiError } from '../api/client'
import { loadSubjects } from '../api/options'
import type { AttemptMode, AttemptStatus, AttemptSummary } from '../api/types'
import BlockStatus from '../components/BlockStatus'
import { LibraryEmpty, LibraryPagination } from '../components/Library'
import { useBlockData } from '../hooks/useBlockData'
import { pickOption, toPositiveInt, withChanges } from '../utils/searchParams'
import './HistoryPage.css'

const PAGE_SIZE = 10
const TITLE_PREVIEW_LENGTH = 64

const MODE_LABELS: Record<AttemptMode, string> = {
  practice: 'Ôn tập',
  exam: 'Thi thử',
}

const STATUS_LABELS: Record<AttemptStatus, string> = {
  in_progress: 'Chưa nộp',
  submitted: 'Đã nộp',
}

const SORT_LABELS: Record<AttemptSort, string> = {
  '-startedAt': 'Mới nhất',
  startedAt: 'Cũ nhất',
  '-score': 'Điểm cao nhất',
  score: 'Điểm thấp nhất',
}

type FilterKey = 'subjectId' | 'mode' | 'status' | 'sort'

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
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
  if (minutes > 0) {
    return seconds ? `${minutes} phút ${seconds} giây` : `${minutes} phút`
  }
  return `${seconds} giây`
}

// Trên API, thi thử đã hết giờ vẫn là in_progress cho đến khi nộp.
function deadline(attempt: AttemptSummary) {
  return attempt.status === 'in_progress' &&
    attempt.mode === 'exam' &&
    attempt.timeLimitSec !== null
    ? Date.parse(attempt.startedAt) + attempt.timeLimitSec * 1000
    : Infinity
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

function HistoryRow({
  attempt,
  now,
  historySearch,
}: {
  attempt: AttemptSummary
  now: number
  historySearch: string
}) {
  const [expanded, setExpanded] = useState(false)
  const title = attempt.set.title
  const submitted = attempt.status === 'submitted'
  const expired = deadline(attempt) <= now
  const ModeIcon = attempt.mode === 'practice' ? BookOpenCheck : Timer
  const StatusIcon = submitted ? CheckCircle2 : expired ? Hourglass : Clock
  const status = submitted ? 'Đã nộp' : expired ? 'Đã hết giờ' : 'Đang làm'
  const action = submitted ? 'Xem lại' : expired ? 'Mở để nộp' : 'Làm tiếp'
  const date = formatDateTime(attempt.startedAt)

  return (
    <tr className={submitted ? undefined : 'history-pending'}>
      <td className="history-title">
        {title.length > TITLE_PREVIEW_LENGTH ? (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            <strong>
              {expanded
                ? title
                : `${title.slice(0, TITLE_PREVIEW_LENGTH).trimEnd()}…`}
            </strong>
            <ChevronDown size={17} aria-hidden="true" />
          </button>
        ) : (
          <strong>{title}</strong>
        )}
      </td>
      <td className="history-mode">
        <span className={attempt.mode === 'exam' ? 'is-exam' : undefined}>
          <ModeIcon size={17} aria-hidden="true" />
          {MODE_LABELS[attempt.mode]}
        </span>
      </td>
      <td className="history-time">
        <time dateTime={attempt.startedAt}>
          <CalendarDays size={15} aria-hidden="true" />
          <span className="history-label">Bắt đầu lúc </span>
          {date}
        </time>
        {attempt.submittedAt && (
          <span>
            <Clock size={15} aria-hidden="true" />
            <span className="history-label">Thời gian làm bài </span>
            {formatDuration(attempt.startedAt, attempt.submittedAt)}
          </span>
        )}
      </td>
      <td className="history-score">
        {submitted && attempt.score !== null ? (
          <div>
            <strong>
              {attempt.score.toLocaleString('vi-VN', {
                maximumFractionDigits: 2,
              })}
              <small>/10</small>
            </strong>
            <progress value={attempt.score} max={10} aria-hidden="true" />
          </div>
        ) : (
          '—'
        )}
      </td>
      <td className="history-state">
        <span
          className={
            submitted ? 'is-submitted' : expired ? 'is-expired' : 'is-active'
          }
        >
          <StatusIcon size={15} aria-hidden="true" />
          {status}
        </span>
      </td>
      <td className="history-cta">
        <Link
          className={
            submitted
              ? 'ui-button ui-button-ghost'
              : 'ui-button ui-button-primary'
          }
          aria-label={`${action} ${title}, ${date}`}
          to={
            submitted
              ? `/attempts/${attempt.id}/result`
              : `/attempts/${attempt.id}`
          }
          state={submitted ? { historySearch } : undefined}
        >
          {action}
          {submitted ? (
            <ChevronRight size={17} aria-hidden="true" />
          ) : (
            <ArrowRight size={17} aria-hidden="true" />
          )}
        </Link>
      </td>
    </tr>
  )
}

export default function HistoryPage() {
  // Bộ lọc và trang hiện tại nằm trên URL (vd: /history?mode=exam&page=2),
  // nên xem lại bài xong bấm Back vẫn về đúng trang và bộ lọc cũ.
  const [searchParams, setSearchParams] = useSearchParams()

  const subjectId = toPositiveInt(searchParams.get('subjectId'))
  const mode = pickOption(searchParams.get('mode'), MODE_LABELS)
  const status = pickOption(searchParams.get('status'), STATUS_LABELS)
  const sort = pickOption(searchParams.get('sort'), SORT_LABELS) ?? '-startedAt'
  const page = toPositiveInt(searchParams.get('page')) ?? 1
  const hasFilter =
    subjectId !== undefined || mode !== undefined || status !== undefined

  const subjects = useBlockData(loadSubjects)
  const toolbar = useRef<HTMLDivElement>(null)
  const [showFilters, setShowFilters] = useState(!!subjectId || !!mode)
  const extraFilters = Number(!!subjectId) + Number(!!mode)
  const [attempts, setAttempts] = useState<AttemptSummary[]>([])
  const [total, setTotal] = useState(0)
  const [now, setNow] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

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
            (current) =>
              withChanges(current, {
                page: lastPage > 1 ? String(lastPage) : undefined,
              }),
            { replace: true },
          )
          return
        }

        setAttempts(response.data)
        setTotal(response.meta.total)
        setNow(Date.now())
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

  // Chỉ cập nhật khi có bài hết giờ, không tải lại cả danh sách.
  useEffect(() => {
    const next = Math.min(
      ...attempts.map(deadline).filter((time) => time > now),
    )
    if (!Number.isFinite(next)) return
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(0, next - Date.now()),
    )
    return () => window.clearTimeout(timer)
  }, [attempts, now])

  // replace: đổi bộ lọc không tạo thêm mục trong lịch sử trình duyệt,
  // nên bấm Back là rời trang luôn, không phải lùi qua từng lần lọc.
  function updateParams(changes: Record<string, string | undefined>) {
    setSearchParams((current) => withChanges(current, changes), {
      replace: true,
    })
  }

  // Đổi bộ lọc hoặc cách sắp xếp thì quay về trang 1
  function changeFilter(key: FilterKey, value: string) {
    updateParams({ [key]: value || undefined, page: undefined })
  }

  function goToPage(nextPage: number) {
    updateParams({ page: nextPage > 1 ? String(nextPage) : undefined })
  }

  function clearFilters() {
    toolbar.current?.focus()
    updateParams({
      subjectId: undefined,
      mode: undefined,
      status: undefined,
      page: undefined,
    })
  }

  const first = (page - 1) * PAGE_SIZE + 1
  const last = first + attempts.length - 1
  const historySearch = searchParams.toString()
  const sortDirection = sort.startsWith('-') ? 'descending' : 'ascending'
  const byScore = sort === 'score' || sort === '-score'
  const empty = !loading && !error && attempts.length === 0

  return (
    <section className="study-page library history-page">
      <header className="study-title">
        <h1>Lịch sử làm bài</h1>
        <div className="history-meta">
          <p role="status" aria-atomic="true">
            {loading
              ? 'Đang tải lịch sử…'
              : error
                ? 'Chưa tải được lịch sử'
                : total > PAGE_SIZE
                  ? `${first}–${last} trong ${total} lượt làm bài`
                  : `${total} lượt làm bài`}
          </p>
          {hasFilter && !empty && (
            <button
              type="button"
              className="ui-button ui-button-ghost"
              onClick={clearFilters}
            >
              <X size={16} aria-hidden="true" />
              Xóa bộ lọc
            </button>
          )}
        </div>
      </header>

      <div
        ref={toolbar}
        className="library-toolbar history-tools"
        tabIndex={-1}
        role="group"
        aria-label="Lọc và sắp xếp lịch sử"
      >
        <div
          className="history-tabs"
          role="radiogroup"
          aria-label="Trạng thái bài làm"
        >
          {Object.entries({ '': 'Tất cả', ...STATUS_LABELS }).map(
            ([value, label]) => (
              <label key={value}>
                <input
                  type="radio"
                  name="status"
                  value={value}
                  checked={(status ?? '') === value}
                  onChange={() => changeFilter('status', value)}
                />
                {label}
              </label>
            ),
          )}
        </div>
        <button
          type="button"
          className="ui-button ui-button-secondary history-toggle"
          aria-expanded={showFilters}
          aria-controls="history-filters"
          onClick={() => setShowFilters(!showFilters)}
        >
          <SlidersHorizontal size={17} aria-hidden="true" />
          Bộ lọc{extraFilters ? ` (${extraFilters})` : ''}
        </button>
        <div
          className={
            showFilters ? 'history-filters is-open' : 'history-filters'
          }
          id="history-filters"
        >
          <select
            name="subjectId"
            className="ui-input"
            aria-label="Lọc theo môn"
            value={subjectId ?? ''}
            disabled={!subjects.data?.length && !subjectId}
            onChange={(event) => changeFilter('subjectId', event.target.value)}
          >
            <option value="">
              {subjects.loading ? 'Đang tải môn…' : 'Tất cả môn'}
            </option>
            {subjectId &&
              !subjects.data?.some((item) => item.id === subjectId) && (
                <option value={subjectId}>
                  {subjects.data ? 'Môn không khả dụng' : 'Môn đã chọn'}
                </option>
              )}
            {subjects.data?.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <select
            name="mode"
            className="ui-input"
            aria-label="Lọc theo chế độ"
            value={mode ?? ''}
            onChange={(event) => changeFilter('mode', event.target.value)}
          >
            <option value="">Tất cả chế độ</option>
            <option value="practice">{MODE_LABELS.practice}</option>
            <option value="exam">{MODE_LABELS.exam}</option>
          </select>
        </div>
        <div className="history-sort">
          <ArrowUpDown size={16} aria-hidden="true" />
          <select
            name="sort"
            className="ui-input"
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
      </div>

      {subjects.error && (
        <BlockStatus
          loading={false}
          error="Không tải được bộ lọc môn học."
          onRetry={subjects.reload}
        />
      )}
      <BlockStatus
        loading={loading}
        error={error || null}
        onRetry={() => setReloadKey((current) => current + 1)}
      />
      {empty &&
        (hasFilter ? (
          <LibraryEmpty
            title="Không có lượt nào khớp bộ lọc"
            description="Thử đổi môn học, chế độ hoặc trạng thái."
            onClear={clearFilters}
          />
        ) : (
          <div className="ui-card library-empty" role="status">
            <span className="study-icon">
              <ListChecks aria-hidden="true" />
            </span>
            <h2>Bạn chưa làm bài nào</h2>
            <p>Các lượt ôn tập và thi thử sẽ hiện ở đây.</p>
            <Link className="ui-button ui-button-primary" to="/exams/start">
              Bắt đầu làm bài <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        ))}
      {!loading && !error && attempts.length > 0 && (
        <>
          <div className="history-table-wrapper">
            <table className="history-table" aria-label="Lịch sử làm bài">
              <thead>
                <tr>
                  <th scope="col">Đề kiểm tra</th>
                  <th scope="col">Chế độ</th>
                  <th
                    scope="col"
                    aria-sort={byScore ? undefined : sortDirection}
                  >
                    Thời gian
                  </th>
                  <th
                    scope="col"
                    aria-sort={byScore ? sortDirection : undefined}
                  >
                    Điểm
                  </th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((attempt) => (
                  <HistoryRow
                    key={attempt.id}
                    attempt={attempt}
                    now={now}
                    historySearch={historySearch}
                  />
                ))}
              </tbody>
            </table>
          </div>
          <LibraryPagination
            meta={{ page, total, pageSize: PAGE_SIZE }}
            onChange={goToPage}
          />
        </>
      )}
    </section>
  )
}
