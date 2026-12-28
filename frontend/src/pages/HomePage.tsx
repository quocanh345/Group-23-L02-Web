import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import {
  ArrowRight,
  BookOpen,
  Clock,
  FilePenLine,
  PlayCircle,
  Sparkles,
} from 'lucide-react'
import { attemptsApi } from '../api/attempts'
import { statsApi } from '../api/stats'
import { subjectsApi } from '../api/subjects'
import type { AttemptDetails, StatsToday, Subject } from '../api/types'
import { useAuth } from '../context/auth-context'

const QUICK_ACTIONS = [
  {
    to: '/exams/ai?mode=document',
    icon: Sparkles,
    accent: true,
    title: 'Tạo đề bằng AI',
    description: 'Sinh câu hỏi từ tài liệu hoặc ôn tập câu hay sai',
  },
  {
    to: '/exams/start',
    icon: PlayCircle,
    accent: false,
    title: 'Chế độ làm bài',
    description: 'Ôn tập tức thì hoặc thi thử có đếm ngược',
  },
  {
    to: '/subjects',
    icon: BookOpen,
    accent: false,
    title: 'Danh sách môn',
    description: 'Quản lý môn học và ngân hàng câu hỏi',
  },
  {
    to: '/exams/manual',
    icon: FilePenLine,
    accent: false,
    title: 'Tạo đề thủ công',
    description: 'Chọn lọc câu hỏi trong ngân hàng để tạo đề',
  },
] as const

type SubjectsData = { subjects: Subject[]; total: number }

// Mỗi khối gọi API riêng: khối này lỗi thì các khối khác vẫn hiện bình thường.
function loadToday(): Promise<StatsToday> {
  return statsApi.getToday().then((response) => response.data)
}

function loadSubjects(): Promise<SubjectsData> {
  return subjectsApi.getAll({ pageSize: 6 }).then((response) => ({
    subjects: response.data,
    total: response.meta.total,
  }))
}

// Lượt đã nộp gần nhất, rồi lấy chi tiết để có số câu đúng.
async function loadLatestResult(): Promise<AttemptDetails | null> {
  const list = await attemptsApi.list({ status: 'submitted', pageSize: 1 })
  const latest = list.data[0]

  if (!latest) return null

  const detail = await attemptsApi.getById(latest.id)
  return detail.data
}

// Lượt đang làm dở gần nhất để nhắc người dùng tiếp tục nhanh
async function loadInProgressAttempt(): Promise<AttemptDetails | null> {
  const list = await attemptsApi.list({ status: 'in_progress', pageSize: 1 })
  const latest = list.data[0]

  if (!latest) return null

  const detail = await attemptsApi.getById(latest.id)
  return detail.data
}

type BlockState<T> = {
  data: T | null
  loading: boolean
  error: string | null
}

function useBlockData<T>(load: () => Promise<T>) {
  const [state, setState] = useState<BlockState<T>>({
    data: null,
    loading: true,
    error: null,
  })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true

    load()
      .then((data) => {
        if (active) setState({ data, loading: false, error: null })
      })
      .catch((err: unknown) => {
        if (!active) return

        setState({
          data: null,
          loading: false,
          error: err instanceof Error ? err.message : 'Không tải được dữ liệu.',
        })
      })

    return () => {
      active = false
    }
  }, [load, reloadKey])

  const reload = () => {
    setState({ data: null, loading: true, error: null })
    setReloadKey((key) => key + 1)
  }

  return { ...state, reload }
}

function BlockStatus({
  loading,
  error,
  onRetry,
}: {
  loading: boolean
  error: string | null
  onRetry: () => void
}) {
  if (loading) {
    return (
      <div className="ux-skeleton-lines" role="status" aria-label="Đang tải">
        <div className="ux-skeleton-line w-75" />
        <div className="ux-skeleton-line w-100" />
        <div className="ux-skeleton-line w-60" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="home-block-error">
        <p className="status-error" role="alert">
          {error}
        </p>
        <button type="button" onClick={onRetry}>
          Thử lại
        </button>
      </div>
    )
  }

  return null
}

function BlockHeader({
  icon,
  title,
  link,
}: {
  icon: string
  title: string
  link?: { to: string; label: string }
}) {
  return (
    <div className="home-block-header">
      <h2>
        <span aria-hidden="true">{icon}</span> {title}
      </h2>

      {link && (
        <Link to={link.to} className="home-link">
          {link.label} →
        </Link>
      )}
    </div>
  )
}

const scoreFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })

// Thời gian làm bài dạng mm:ss, quá 1 giờ thì h:mm:ss.
function formatDuration(startedAt: string, submittedAt: string | null) {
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
  const mmss = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`

  return hours > 0 ? `${hours}:${mmss}` : mmss
}

function formatRemaining(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const rem = safe % 60
  const mmss = `${String(minutes).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
  return hours > 0 ? `${hours}:${mmss}` : mmss
}

function ScoreRing({ score, percent }: { score: number; percent: number }) {
  const radius = 52
  const circumference = 2 * Math.PI * radius

  return (
    <div className="home-score-ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="home-score-track" cx="60" cy="60" r={radius} />
        <circle
          className="home-score-value"
          cx="60"
          cy="60"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
        />
      </svg>

      <div className="home-score-text">
        <strong>
          {scoreFormat.format(score)}
          <small>/10</small>
        </strong>
        <span>({percent}%)</span>
      </div>
    </div>
  )
}

function EmptyState({ children }: { children: ReactNode }) {
  return <div className="home-empty">{children}</div>
}

function ResumeAttemptBanner({ attempt }: { attempt: AttemptDetails }) {
  const total = attempt.totalQuestions
  const answered = attempt.questions.filter(
    (question) => question.selectedOptionId !== null,
  ).length
  const percent = total > 0 ? Math.round((answered / total) * 100) : 0
  const isOverdue =
    attempt.mode === 'exam' &&
    attempt.remainingSec !== null &&
    attempt.remainingSec <= 0

  return (
    <section className="ux-resume-banner" aria-label="Bài đang làm dở">
      <div className="ux-resume-info">
        <div className="ux-resume-badges">
          <span
            className={
              isOverdue ? 'ux-pill ux-pill-danger' : 'ux-pill ux-pill-warning'
            }
          >
            {isOverdue ? 'Đã hết giờ — chờ nộp' : 'Đang làm dở'}
          </span>
          <span className="ux-pill ux-pill-neutral">
            {attempt.mode === 'exam' ? 'Thi thử' : 'Ôn tập'}
          </span>
          {attempt.mode === 'exam' &&
            attempt.remainingSec !== null &&
            attempt.remainingSec > 0 && (
              <span className="ux-resume-time">
                <Clock size={14} aria-hidden="true" />
                Còn {formatRemaining(attempt.remainingSec)}
              </span>
            )}
        </div>

        <h2 className="ux-resume-title">{attempt.set.title}</h2>

        <div className="ux-resume-progress">
          <div className="ux-resume-progress-track">
            <div
              className="ux-resume-progress-fill"
              style={{ width: `${percent}%` }}
            />
          </div>
          <span>
            {answered}/{total} câu đã trả lời ({percent}%)
          </span>
        </div>
      </div>

      <Link to={`/attempts/${attempt.id}`} className="ux-resume-cta">
        <span>{isOverdue ? 'Mở để nộp bài' : 'Tiếp tục ngay'}</span>
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  )
}

export default function HomePage() {
  const { user } = useAuth()

  const today = useBlockData(loadToday)
  const subjects = useBlockData(loadSubjects)
  const latest = useBlockData(loadLatestResult)
  const inProgress = useBlockData(loadInProgressAttempt)

  const noSubjects = subjects.data !== null && subjects.data.total === 0

  return (
    <section className="home-page">
      <header className="home-greeting">
        <h1>
          Chào mừng trở lại{user?.fullName ? `, ${user.fullName}` : ''}!{' '}
          <span aria-hidden="true">👋</span>
        </h1>
        <p>
          Cùng EduQuiz tạo đề, ôn tập và kiểm tra kiến thức hiệu quả hơn mỗi
          ngày.
        </p>
      </header>

      {!inProgress.loading && !inProgress.error && inProgress.data && (
        <ResumeAttemptBanner attempt={inProgress.data} />
      )}

      <div className="home-top">
        <div className="home-hero">
          <div>
            <h2>EduQuiz</h2>
            <p className="home-hero-tagline">Tạo đề • Ôn tập • Kiểm tra</p>
            <p>
              Ngân hàng câu hỏi phong phú, tạo đề thông minh bằng AI, ôn luyện
              hiệu quả cho mọi môn học.
            </p>
          </div>
          <span className="home-hero-icon" aria-hidden="true">
            🎓
          </span>
        </div>

        <section className="home-block home-today" aria-label="Hôm nay">
          <BlockHeader icon="📅" title="Hôm nay" />

          <BlockStatus
            loading={today.loading}
            error={today.error}
            onRetry={today.reload}
          />

          {today.data && (
            <div className="home-today-stats">
              <div>
                <strong>{today.data.questionSetCount}</strong>
                <span>Đề đã tạo</span>
              </div>
              <div>
                <strong>{today.data.answeredCount}</strong>
                <span>Câu đã luyện</span>
              </div>
              <div>
                <strong>{today.data.attemptCount}</strong>
                <span>Bài đã làm</span>
              </div>
            </div>
          )}
        </section>
      </div>

      <section className="home-quick" aria-label="Thao tác nhanh">
        <h2>
          <span aria-hidden="true">⚡</span> Thao tác nhanh
        </h2>

        <div className="home-quick-grid">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon
            return (
              <Link
                key={action.to}
                to={action.to}
                className={
                  action.accent
                    ? 'home-quick-card home-quick-card-accent'
                    : 'home-quick-card'
                }
              >
                <span className="home-quick-icon-badge" aria-hidden="true">
                  <Icon size={20} />
                </span>
                <span>
                  <strong>{action.title}</strong>
                  <small>{action.description}</small>
                </span>
                <span aria-hidden="true">›</span>
              </Link>
            )
          })}
        </div>
      </section>

      <div className="home-bottom">
        <section className="home-block" aria-label="Danh sách môn học">
          <BlockHeader
            icon="📖"
            title="Danh sách môn học"
            link={{ to: '/subjects', label: 'Xem tất cả' }}
          />

          <BlockStatus
            loading={subjects.loading}
            error={subjects.error}
            onRetry={subjects.reload}
          />

          {subjects.data && subjects.data.total === 0 && (
            <EmptyState>
              <p>
                Bạn chưa có môn học nào. Tạo môn học đầu tiên để thêm câu hỏi và
                tạo đề.
              </p>
              <Link to="/subjects" className="home-action">
                Tạo môn học
              </Link>
            </EmptyState>
          )}

          {subjects.data && subjects.data.total > 0 && (
            <div className="home-subject-grid">
              {subjects.data.subjects.map((subject) => (
                <Link
                  key={subject.id}
                  to={`/subjects/${subject.id}`}
                  className="home-subject-card"
                >
                  <span className="home-subject-badge" aria-hidden="true">
                    {subject.name.trim().charAt(0).toUpperCase()}
                  </span>
                  <span>
                    <strong>{subject.name}</strong>
                    <small>{subject.questionCount} câu hỏi</small>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="home-block" aria-label="Kết quả gần nhất">
          <BlockHeader
            icon="🏆"
            title="Kết quả gần nhất"
            link={{ to: '/history', label: 'Xem lịch sử' }}
          />

          <BlockStatus
            loading={latest.loading}
            error={latest.error}
            onRetry={latest.reload}
          />

          {!latest.loading && !latest.error && latest.data === null && (
            <EmptyState>
              {noSubjects ? (
                <>
                  <p>Bạn chưa làm bài nào. Hãy tạo môn học và câu hỏi trước.</p>
                  <Link to="/subjects" className="home-action">
                    Tạo môn học
                  </Link>
                </>
              ) : (
                <>
                  <p>
                    Bạn chưa nộp bài nào. Chọn một đề để ôn tập hoặc thi thử.
                  </p>
                  <Link to="/exams/start" className="home-action">
                    Bắt đầu làm bài
                  </Link>
                </>
              )}
            </EmptyState>
          )}

          {latest.data && <LatestResult attempt={latest.data} />}
        </section>
      </div>
    </section>
  )
}

function LatestResult({ attempt }: { attempt: AttemptDetails }) {
  const total = attempt.totalQuestions
  const correct = attempt.correctCount ?? 0
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0

  return (
    <div className="home-result">
      <p className="home-result-title">
        <Link to={`/attempts/${attempt.id}/result`}>{attempt.set.title}</Link>
        <span>{attempt.mode === 'exam' ? 'Thi thử' : 'Ôn tập'}</span>
      </p>

      <div className="home-result-body">
        <ScoreRing score={attempt.score ?? 0} percent={percent} />

        <dl className="home-result-facts">
          <div>
            <dt>Số câu đúng:</dt>
            <dd>
              {correct}/{total}
            </dd>
          </div>
          <div>
            <dt>Thời gian:</dt>
            <dd>{formatDuration(attempt.startedAt, attempt.submittedAt)}</dd>
          </div>
          <div>
            <dt>Tổng số câu:</dt>
            <dd>{total}</dd>
          </div>
        </dl>
      </div>

      <p className="home-result-done">✓ Kết quả: Hoàn thành bài làm!</p>
    </div>
  )
}
