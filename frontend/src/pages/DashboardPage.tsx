import { useEffect, useState } from 'react'
import DashboardTodo from '../components/DashboardTodo'
import type { TodoTask } from '../components/DashboardTodo'
import { useAuth } from '../context/auth-context'
import { statsApi } from '../api/stats'
import type { StatsToday } from '../api/types'
import {
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Files,
  BookOpenCheck,
  ClipboardCheck,
} from 'lucide-react'

const WEEK_DAYS = [
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
  'Chủ Nhật',
]

function addDays(date: Date, days: number) {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}

function getMonday(date: Date) {
  const day = date.getDay()
  const offset = day === 0 ? -6 : 1 - day
  return addDays(date, offset)
}

function dateKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getGreetingInfo(hour: number) {
  if (hour < 11) {
    return {
      text: 'Chào buổi sáng!',
      icon: Sunrise,
      className: 'morning',
    }
  }

  if (hour < 14) {
    return {
      text: 'Chào buổi trưa!',
      icon: Sun,
      className: 'noon',
    }
  }

  if (hour < 18) {
    return {
      text: 'Chào buổi chiều!',
      icon: Sunset,
      className: 'afternoon',
    }
  }

  return {
    text: 'Chào buổi tối!',
    icon: Moon,
    className: 'night',
  }
}

function DashboardContent({
  userId,
  fullName,
}: {
  userId: number
  fullName: string
}) {
  const [now, setNow] = useState(() => new Date())
  const [selectedDate, setSelectedDate] = useState(() => new Date())
  const [todayStats, setTodayStats] = useState<StatsToday | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState('')
  const [statsRetryKey, setStatsRetryKey] = useState(0)
  const storageKey = `eduquiz-dashboard-tasks-user-${userId}`

  const [tasks, setTasks] = useState<TodoTask[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey)
      const parsed: unknown = saved ? JSON.parse(saved) : []

      return Array.isArray(parsed)
        ? parsed.filter(
            (task): task is TodoTask =>
              task !== null &&
              typeof task === 'object' &&
              typeof task.id === 'string' &&
              typeof task.date === 'string' &&
              typeof task.title === 'string' &&
              typeof task.time === 'string' &&
              typeof task.completed === 'boolean',
          )
        : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(tasks))
    } catch (error) {
      console.error('Không thể lưu danh sách công việc:', error)
    }
  }, [storageKey, tasks])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date())
    }, 1000)

    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let active = true

    statsApi
      .getToday()
      .then((response) => {
        if (!active) return

        setTodayStats(response.data)
        setStatsError('')
      })
      .catch((error: unknown) => {
        if (!active) return

        setStatsError(
          error instanceof Error
            ? error.message
            : 'Không thể tải thống kê hôm nay.',
        )
      })
      .finally(() => {
        if (active) setStatsLoading(false)
      })

    return () => {
      active = false
    }
  }, [statsRetryKey])

  const monday = getMonday(selectedDate)
  const week = WEEK_DAYS.map((label, index) => ({
    label,
    date: addDays(monday, index),
  }))

  const weekEnd = addDays(monday, 6)

  const formattedTime = now.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })

  const formattedDate = now.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const selectedDateLabel = selectedDate.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const greeting = getGreetingInfo(now.getHours())
  const GreetingIcon = greeting.icon

  return (
    <section className="dashboard-page">
      <div className="dashboard-hero">
        <div>
          <h1 className="dashboard-greeting">
            <span>
              {greeting.text.replace('!', '')}
              {fullName ? `, ${fullName}` : ''}!
            </span>

            <GreetingIcon
              className={`dashboard-greeting-icon ${greeting.className}`}
              size={30}
              strokeWidth={2}
              aria-hidden="true"
            />
          </h1>
          <p>Hôm nay bạn có những kế hoạch học tập gì?</p>
        </div>

        <div className="dashboard-clock">
          <span>{formattedDate}</span>
          <strong>{formattedTime}</strong>
        </div>
      </div>

      <div className="dashboard-stats">
        <div className="dashboard-stat">
          <div className="dashboard-stat-header">
            <span>Đề đã tạo</span>
            <Files size={20} aria-hidden="true" />
          </div>

          <strong>
            {statsLoading ? '...' : (todayStats?.questionSetCount ?? '—')}
          </strong>
          <small>Hoạt động hôm nay</small>
        </div>

        <div className="dashboard-stat">
          <div className="dashboard-stat-header">
            <span>Câu đã luyện</span>
            <BookOpenCheck size={20} aria-hidden="true" />
          </div>

          <strong>
            {statsLoading ? '...' : (todayStats?.answeredCount ?? '—')}
          </strong>
          <small>Hoạt động hôm nay</small>
        </div>

        <div className="dashboard-stat">
          <div className="dashboard-stat-header">
            <span>Bài đã làm</span>
            <ClipboardCheck size={20} aria-hidden="true" />
          </div>

          <strong>
            {statsLoading ? '...' : (todayStats?.attemptCount ?? '—')}
          </strong>
          <small>Hoạt động hôm nay</small>
        </div>
      </div>

      {statsError && (
        <div className="ai-review-note" role="alert">
          <span>Không thể tải thống kê: {statsError}</span>{' '}
          <button
            type="button"
            onClick={() => {
              setStatsLoading(true)
              setStatsError('')
              setStatsRetryKey((key) => key + 1)
            }}
          >
            Thử lại
          </button>
        </div>
      )}

      <section className="dashboard-schedule">
        <div className="dashboard-section-heading">
          <div>
            <h2>Thời gian biểu của tôi</h2>
            <p>Chọn một ngày để xem kế hoạch học tập.</p>
          </div>

          <div className="dashboard-week-controls">
            <button
              type="button"
              aria-label="Tuần trước"
              onClick={() => setSelectedDate((date) => addDays(date, -7))}
            >
              ‹
            </button>

            <span>
              {monday.getMonth() === weekEnd.getMonth() &&
              monday.getFullYear() === weekEnd.getFullYear()
                ? `${monday.getDate()}–${weekEnd.getDate()}/${weekEnd.getMonth() + 1}`
                : `${monday.getDate()}/${monday.getMonth() + 1}–${weekEnd.getDate()}/${weekEnd.getMonth() + 1}`}
            </span>

            <button
              type="button"
              aria-label="Tuần sau"
              onClick={() => setSelectedDate((date) => addDays(date, 7))}
            >
              ›
            </button>
          </div>
        </div>

        <div className="dashboard-week">
          {week.map(({ label, date }) => {
            const selected = dateKey(date) === dateKey(selectedDate)
            const today = dateKey(date) === dateKey(now)

            return (
              <button
                key={dateKey(date)}
                type="button"
                className={[
                  'dashboard-day',
                  selected ? 'selected' : '',
                  today ? 'today' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                aria-pressed={selected}
                onClick={() => setSelectedDate(date)}
              >
                <strong>{label}</strong>
                <span>
                  {date.getDate()}/{date.getMonth() + 1}
                </span>
                {today && <span className="dashboard-today-dot" />}
              </button>
            )
          })}
        </div>

        <div className="dashboard-tasks">
          <DashboardTodo
            key={dateKey(selectedDate)}
            selectedDateKey={dateKey(selectedDate)}
            selectedDateLabel={selectedDateLabel}
            tasks={tasks}
            setTasks={setTasks}
          />
        </div>
      </section>
    </section>
  )
}

export default function DashboardPage() {
  const { user } = useAuth()

  if (!user) {
    return null
  }

  return (
    <DashboardContent
      key={user.id}
      userId={user.id}
      fullName={user.fullName ?? ''}
    />
  )
}
