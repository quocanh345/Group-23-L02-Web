import { useCallback, useEffect, useState } from 'react'
import DashboardTodo from '../components/DashboardTodo'
import { useAuth } from '../context/auth-context'
import { useToast } from '../context/toast-context'
import { statsApi } from '../api/stats'
import { studyTasksApi } from '../api/studyTasks'
import { ApiError } from '../api/client'
import type { StatsToday, StudyTask } from '../api/types'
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

const DATE_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

interface LegacyLocalTask {
  date: string
  title: string
  time: string
  completed: boolean
}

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

function readLegacyLocalTasks(storageKey: string): LegacyLocalTask[] {
  try {
    const saved = localStorage.getItem(storageKey)
    if (!saved) return []
    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed)) return []

    return parsed.filter(
      (task): task is LegacyLocalTask =>
        task !== null &&
        typeof task === 'object' &&
        typeof (task as Record<string, unknown>).date === 'string' &&
        DATE_PATTERN.test(String((task as Record<string, unknown>).date)) &&
        typeof (task as Record<string, unknown>).title === 'string' &&
        String((task as Record<string, unknown>).title).trim().length > 0 &&
        typeof (task as Record<string, unknown>).time === 'string' &&
        TIME_PATTERN.test(String((task as Record<string, unknown>).time)) &&
        typeof (task as Record<string, unknown>).completed === 'boolean',
    )
  } catch {
    return []
  }
}

function DashboardContent({
  userId,
  fullName,
}: {
  userId: number
  fullName: string
}) {
  const toast = useToast()
  const [now, setNow] = useState(() => new Date())
  const [selectedDate, setSelectedDate] = useState(() => new Date())
  const [todayStats, setTodayStats] = useState<StatsToday | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState('')
  const [statsRetryKey, setStatsRetryKey] = useState(0)

  const [tasks, setTasks] = useState<StudyTask[]>([])
  const [tasksLoading, setTasksLoading] = useState(true)
  const [tasksError, setTasksError] = useState('')
  const [tasksRetryKey, setTasksRetryKey] = useState(0)

  const legacyStorageKey = `eduquiz-dashboard-tasks-user-${userId}`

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

  // Tải danh sách công việc từ backend và tự chuyển dữ liệu cũ từ localStorage (nếu có)
  useEffect(() => {
    let active = true

    async function loadTasks() {
      setTasksLoading(true)
      setTasksError('')

      try {
        const response = await studyTasksApi.list()
        if (!active) return

        let serverTasks = response.data
        const legacyTasks = readLegacyLocalTasks(legacyStorageKey)

        if (legacyTasks.length > 0) {
          const migrated: StudyTask[] = []
          const remaining: LegacyLocalTask[] = [...legacyTasks]
          const existingKeys = new Set(
            serverTasks.map(
              (task) => `${task.date}|${task.time}|${task.title.trim()}`,
            ),
          )

          const persistRemaining = (items: LegacyLocalTask[]) => {
            try {
              if (items.length === 0) {
                localStorage.removeItem(legacyStorageKey)
              } else {
                localStorage.setItem(legacyStorageKey, JSON.stringify(items))
              }
            } catch {
              // Bỏ qua lỗi ghi localStorage
            }
          }

          for (const item of legacyTasks) {
            const normalizedTitle = item.title.trim().slice(0, 300)
            const key = `${item.date}|${item.time}|${normalizedTitle}`

            if (existingKeys.has(key)) {
              const idx = remaining.indexOf(item)
              if (idx >= 0) remaining.splice(idx, 1)
              persistRemaining(remaining)
              continue
            }

            try {
              const created = await studyTasksApi.create({
                date: item.date,
                title: normalizedTitle,
                time: item.time,
                completed: item.completed,
              })
              migrated.push(created.data)
              existingKeys.add(key)

              const idx = remaining.indexOf(item)
              if (idx >= 0) remaining.splice(idx, 1)
              persistRemaining(remaining)
            } catch (err) {
              // Chỉ bỏ khỏi localStorage nếu dữ liệu cũ vĩnh viễn không hợp lệ (400),
              // còn lỗi mạng / máy chủ thì giữ lại để đồng bộ ở lần tải sau.
              if (err instanceof ApiError && err.status === 400) {
                const idx = remaining.indexOf(item)
                if (idx >= 0) remaining.splice(idx, 1)
                persistRemaining(remaining)
              }
            }
          }

          if (!active) return

          if (migrated.length > 0) {
            serverTasks = [...serverTasks, ...migrated]
            if (remaining.length > 0) {
              toast.info(
                `Đã đồng bộ ${migrated.length} công việc cũ, còn ${remaining.length} công việc chưa gửi được sẽ giữ lại để thử lại sau.`,
              )
            } else {
              toast.info(
                `Đã đồng bộ ${migrated.length} công việc cũ lên tài khoản của bạn.`,
              )
            }
          }
        }

        setTasks(serverTasks)
      } catch (error: unknown) {
        if (!active) return

        setTasksError(
          error instanceof Error
            ? error.message
            : 'Không thể tải danh sách công việc.',
        )
      } finally {
        if (active) setTasksLoading(false)
      }
    }

    void loadTasks()

    return () => {
      active = false
    }
  }, [legacyStorageKey, tasksRetryKey, toast])

  const handleCreateTask = useCallback(
    async (input: { date: string; title: string; time: string }) => {
      try {
        const response = await studyTasksApi.create(input)
        setTasks((current) => [...current, response.data])
        toast.success('Đã thêm công việc vào thời gian biểu.')
        return true
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'Không thể thêm công việc.',
        )
        return false
      }
    },
    [toast],
  )

  const handleUpdateTask = useCallback(
    async (
      id: number,
      input: { title?: string; time?: string; completed?: boolean },
    ) => {
      const previous = tasks
      // Cập nhật giao diện tức thì (optimistic)
      setTasks((current) =>
        current.map((task) => (task.id === id ? { ...task, ...input } : task)),
      )

      try {
        const response = await studyTasksApi.update(id, input)
        setTasks((current) =>
          current.map((task) => (task.id === id ? response.data : task)),
        )
        if (input.title !== undefined || input.time !== undefined) {
          toast.success('Đã cập nhật công việc.')
        }
        return true
      } catch (err) {
        setTasks(previous)
        toast.error(
          err instanceof Error ? err.message : 'Không thể cập nhật công việc.',
        )
        return false
      }
    },
    [tasks, toast],
  )

  const handleDeleteTask = useCallback(
    async (id: number) => {
      try {
        await studyTasksApi.remove(id)
        setTasks((current) => current.filter((task) => task.id !== id))
        toast.info('Đã xóa công việc.')
        return true
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : 'Không thể xóa công việc.',
        )
        return false
      }
    },
    [toast],
  )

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

  const taskCountByDate = new Map<string, { total: number; pending: number }>()
  for (const task of tasks) {
    const entry = taskCountByDate.get(task.date) ?? { total: 0, pending: 0 }
    entry.total += 1
    if (!task.completed) entry.pending += 1
    taskCountByDate.set(task.date, entry)
  }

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
            <p>
              Chọn một ngày để xem và quản lý kế hoạch học tập được lưu trên tài
              khoản.
            </p>
          </div>

          <div className="dashboard-week-controls">
            <button
              type="button"
              className="ux-today-jump-btn"
              onClick={() => setSelectedDate(new Date())}
            >
              Hôm nay
            </button>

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
            const key = dateKey(date)
            const selected = key === dateKey(selectedDate)
            const today = key === dateKey(now)
            const daySummary = taskCountByDate.get(key)

            return (
              <button
                key={key}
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
                {daySummary && daySummary.total > 0 && (
                  <span
                    className={
                      daySummary.pending > 0
                        ? 'ux-day-task-badge'
                        : 'ux-day-task-badge done'
                    }
                    title={`${daySummary.total} công việc`}
                  >
                    {daySummary.total} việc
                  </span>
                )}
                {today && <span className="dashboard-today-dot" />}
              </button>
            )
          })}
        </div>

        {tasksError && (
          <div className="ai-review-note" role="alert">
            <span>{tasksError}</span>{' '}
            <button
              type="button"
              onClick={() => setTasksRetryKey((key) => key + 1)}
            >
              Thử lại
            </button>
          </div>
        )}

        <div className="dashboard-tasks">
          <DashboardTodo
            key={dateKey(selectedDate)}
            selectedDateKey={dateKey(selectedDate)}
            selectedDateLabel={selectedDateLabel}
            tasks={tasks}
            loading={tasksLoading}
            onCreateTask={handleCreateTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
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
