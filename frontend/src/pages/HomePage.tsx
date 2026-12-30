import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock,
  FilePenLine,
  PlayCircle,
  Sparkles,
} from 'lucide-react'
import { attemptsApi } from '../api/attempts'
import { subjectsApi } from '../api/subjects'
import type { AttemptDetails, Subject } from '../api/types'
import { useAuth } from '../context/auth-context'
import { useBlockData } from '../hooks/useBlockData'
import BlockStatus from '../components/BlockStatus'
import TodayStats from '../components/TodayStats'
import studyOwl from '../assets/study-owl.svg'
import './HomePage.css'

const QUICK_ACTIONS = [
  {
    to: '/exams/ai?mode=document',
    icon: Sparkles,
    title: 'Tạo đề tự động',
    description: 'Từ tài liệu của bạn',
    tone: 'cyan',
  },
  {
    to: '/exams/manual',
    icon: FilePenLine,
    title: 'Tạo đề thủ công',
    description: 'Chọn từng câu hỏi',
    tone: '',
  },
  {
    to: '/exams/start',
    icon: PlayCircle,
    title: 'Làm bài mới',
    description: 'Ôn tập hoặc thi thử',
    tone: 'green',
  },
  {
    to: '/schedule',
    icon: CalendarDays,
    title: 'Lịch học',
    description: 'Lên kế hoạch học',
    tone: 'amber',
  },
]

type SubjectsData = { subjects: Subject[]; total: number }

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
  return detail.data.status === 'in_progress' ? detail.data : null
}

const scoreFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })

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
    <div
      className="home-score-ring"
      role="img"
      aria-label={`${scoreFormat.format(score)} trên 10 điểm, đúng ${percent}%`}
    >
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
        <span>{percent}%</span>
      </div>
    </div>
  )
}

function ResumeAttempt({ attempt }: { attempt: AttemptDetails }) {
  const total = attempt.totalQuestions
  const answered = attempt.questions.filter(
    (q) => q.selectedOptionId !== null,
  ).length
  const percent = total ? Math.round((answered / total) * 100) : 0
  const initial = attempt.mode === 'exam' ? attempt.remainingSec : null
  const [seconds, setSeconds] = useState(initial)

  // Tính từ mốc nhận dữ liệu để đồng hồ vẫn đúng khi quay lại tab.
  useEffect(() => {
    if (!initial || initial <= 0) return
    const end = Date.now() + initial * 1000
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setSeconds(remaining)
      if (!remaining) window.clearInterval(timer)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [initial])
  const expired = seconds !== null && seconds <= 0

  return (
    <div className="home-resume">
      <div className="home-attempt-meta">
        <span>
          {attempt.mode === 'exam' ? 'Thi thử' : 'Ôn tập'} ·{' '}
          {expired ? 'Chờ nộp' : 'Đang làm'}
        </span>
        {seconds !== null && (
          <span className={expired ? 'expired' : 'time'}>
            <Clock size={15} aria-hidden="true" />
            {expired ? 'Đã hết giờ' : `Còn ${formatRemaining(seconds)}`}
          </span>
        )}
      </div>
      <h2 title={attempt.set.title}>{attempt.set.title}</h2>
      <div className="home-progress">
        <progress
          value={answered}
          max={total || 1}
          aria-label="Số câu đã trả lời"
        />
        <span>
          {answered}/{total} câu · {percent}%
        </span>
      </div>
      <Link
        className="ui-button ui-button-primary"
        to={`/attempts/${attempt.id}`}
      >
        {expired ? 'Mở để nộp bài' : 'Tiếp tục làm bài'}{' '}
        <ArrowRight size={17} aria-hidden="true" />
      </Link>
    </div>
  )
}

function StartStudy({ subjects }: { subjects: SubjectsData | null }) {
  const noSubjects = subjects?.total === 0
  const noSets =
    subjects &&
    subjects.total === subjects.subjects.length &&
    subjects.subjects.every((subject) => !subject.questionSetCount)
  const action = noSubjects
    ? {
        url: '/subjects',
        text: 'Tạo môn học',
        hint: 'Bắt đầu với môn học đầu tiên để lưu câu hỏi và tạo đề ôn tập.',
      }
    : noSets
      ? {
          url: '/exams/ai?mode=document',
          text: 'Tạo đề đầu tiên',
          hint: 'Tải tài liệu lên để tạo đề ôn tập cho môn học của bạn.',
        }
      : {
          url: '/exams/start',
          text: 'Bắt đầu làm bài',
          hint: 'Chọn một đề để ôn tập theo nhịp của bạn hoặc thi thử có bấm giờ.',
        }

  return (
    <>
      <p>{action.hint}</p>
      <Link to={action.url} className="ui-button ui-button-primary">
        {action.text}
        <ArrowRight size={17} aria-hidden="true" />
      </Link>
    </>
  )
}

export default function HomePage() {
  const { user } = useAuth()
  const subjects = useBlockData(loadSubjects)
  const latest = useBlockData(loadLatestResult)
  const active = useBlockData(loadInProgressAttempt)
  const name = user?.fullName.trim().split(/\s+/).at(-1)
  const [today] = useState(() => new Date())
  const date = today.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return (
    <section className="study-page home-dashboard">
      <div className="home-grid">
        <header className="home-welcome">
          <div>
            <span className="home-date">
              <CalendarDays size={16} aria-hidden="true" />
              {date}
            </span>
            <h1>Xin chào{name && name.length <= 24 ? `, ${name}` : ''}!</h1>
            <BlockStatus
              loading={active.loading || (!active.data && subjects.loading)}
              error={active.error}
              onRetry={active.reload}
            />
            {active.data ? (
              <ResumeAttempt key={active.data.id} attempt={active.data} />
            ) : (
              !active.loading &&
              !active.error &&
              !subjects.loading && <StartStudy subjects={subjects.data} />
            )}
          </div>
          <img src={studyOwl} width="560" height="420" alt="" />
        </header>

        <TodayStats />

        <section className="home-quick" aria-label="Thao tác nhanh">
          <h2>Thao tác nhanh</h2>
          <div className="home-quick-grid">
            {QUICK_ACTIONS.map(
              ({ to, icon: Icon, title, description, tone }) => (
                <Link to={to} key={to}>
                  <span className={`study-icon ${tone}`}>
                    <Icon size={22} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>{title}</strong>
                    <small>{description}</small>
                  </span>
                  <ChevronRight size={17} aria-hidden="true" />
                </Link>
              ),
            )}
          </div>
        </section>

        <section className="ui-card home-subjects" aria-label="Môn học của tôi">
          <div className="study-card-heading">
            <h2>Môn học của tôi</h2>
            <Link to="/subjects" className="study-link">
              Xem tất cả
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <BlockStatus
            loading={subjects.loading}
            error={subjects.error}
            onRetry={subjects.reload}
          />
          {subjects.data?.total === 0 && (
            <p className="home-empty">
              <BookOpen size={28} aria-hidden="true" />
              Các môn học của bạn sẽ xuất hiện ở đây.
            </p>
          )}
          {!!subjects.data?.total && (
            <div className="home-subject-grid">
              {subjects.data.subjects.map((subject) => (
                <Link key={subject.id} to={`/subjects/${subject.id}`}>
                  <span className="home-subject-badge" aria-hidden="true">
                    {subject.name.trim().charAt(0).toUpperCase()}
                  </span>
                  <span>
                    <strong title={subject.name}>{subject.name}</strong>
                    <small>
                      {subject.questionCount} câu hỏi ·{' '}
                      {subject.questionSetCount} đề
                    </small>
                  </span>
                  <ChevronRight size={16} aria-hidden="true" />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="ui-card home-latest" aria-label="Kết quả gần nhất">
          <div className="study-card-heading">
            <h2>Kết quả gần nhất</h2>
            <Link className="study-link" to="/history">
              Lịch sử
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <BlockStatus
            loading={latest.loading}
            error={latest.error}
            onRetry={latest.reload}
          />
          {!latest.loading && !latest.error && !latest.data && (
            <p className="home-empty">
              <PlayCircle size={28} aria-hidden="true" />
              Nộp bài đầu tiên để xem điểm và số câu đúng.
            </p>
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
  const percent = total ? Math.round((correct / total) * 100) : 0
  const duration = attempt.submittedAt
    ? formatRemaining(
        Math.round(
          (Date.parse(attempt.submittedAt) - Date.parse(attempt.startedAt)) /
            1000,
        ),
      )
    : '—'
  return (
    <div className="home-result">
      <h3 title={attempt.set.title}>{attempt.set.title}</h3>
      <div className="home-result-body">
        <ScoreRing score={attempt.score ?? 0} percent={percent} />
        <dl>
          <div>
            <dt>Chế độ</dt>
            <dd>{attempt.mode === 'exam' ? 'Thi thử' : 'Ôn tập'}</dd>
          </div>
          <div>
            <dt>Số câu đúng</dt>
            <dd>
              {correct}/{total}
            </dd>
          </div>
          <div>
            <dt>Thời gian</dt>
            <dd>{duration}</dd>
          </div>
        </dl>
      </div>
      <Link
        to={`/attempts/${attempt.id}/result`}
        className="ui-button ui-button-secondary"
      >
        Xem kết quả
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </div>
  )
}
