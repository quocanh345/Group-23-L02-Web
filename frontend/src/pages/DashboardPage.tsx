import { useCallback, useEffect, useState } from 'react'
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ListChecks,
} from 'lucide-react'
import DashboardTodo from '../components/DashboardTodo'
import TodayStats from '../components/TodayStats'
import BlockStatus from '../components/BlockStatus'
import { useAuth } from '../context/auth-context'
import { useToast } from '../context/toast-context'
import { studyTasksApi } from '../api/studyTasks'
import { ApiError } from '../api/client'
import type { StudyTask } from '../api/types'
import './DashboardPage.css'

const WEEK_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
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

function DashboardContent({ userId }: { userId: number }) {
  const toast = useToast()
  const [now, setNow] = useState(() => new Date())
  const [selectedDate, setSelectedDate] = useState(() => new Date())

  const [tasks, setTasks] = useState<StudyTask[]>([])
  const [tasksLoading, setTasksLoading] = useState(true)
  const [tasksError, setTasksError] = useState('')
  const [tasksRetryKey, setTasksRetryKey] = useState(0)

  const legacyStorageKey = `eduquiz-dashboard-tasks-user-${userId}`

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date())
    }, 15000)

    return () => window.clearInterval(timer)
  }, [])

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
        toast.success('Đã thêm công việc vào lịch học.')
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
      const previous = tasks.find((task) => task.id === id)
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
        if (previous)
          setTasks((current) =>
            current.map((task) => (task.id === id ? previous : task)),
          )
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

  const startKey = dateKey(monday)
  const endKey = dateKey(weekEnd)
  const selectedKey = dateKey(selectedDate)
  const todayKey = dateKey(now)
  const weekTasks = tasks.filter(
    (task) => task.date >= startKey && task.date <= endKey,
  )
  const done = weekTasks.filter((task) => task.completed).length
  const count = weekTasks.length
  const selectedDateLabel = selectedDate.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const weekLabel = new Intl.DateTimeFormat('vi-VN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatRange(monday, weekEnd)

  return (
    <section className="study-page schedule-page">
      <header className="study-title">
        <div>
          <h1>Lịch học</h1>
          <p>Chọn một ngày để xem và sắp xếp công việc.</p>
        </div>
        <time className="schedule-clock" dateTime={now.toISOString()}>
          <Clock size={17} aria-hidden="true" />
          {formattedTime} · {now.toLocaleDateString('vi-VN')}
        </time>
      </header>
      <div className="schedule-grid">
        <section className="ui-card schedule-week" aria-label="Lịch theo tuần">
          <div className="study-card-heading">
            <h2 aria-live="polite">
              <CalendarDays size={20} aria-hidden="true" />
              {weekLabel}
            </h2>
            <div className="schedule-controls">
              <button
                className="ui-button ui-button-secondary"
                type="button"
                onClick={() => setSelectedDate(new Date())}
              >
                Hôm nay
              </button>
              <button
                className="app-icon-btn"
                type="button"
                aria-label="Tuần trước"
                onClick={() => setSelectedDate((date) => addDays(date, -7))}
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <button
                className="app-icon-btn"
                type="button"
                aria-label="Tuần sau"
                onClick={() => setSelectedDate((date) => addDays(date, 7))}
              >
                <ChevronRight size={20} aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="schedule-days">
            {week.map(({ label, date }) => {
              const key = dateKey(date)
              const today = key === todayKey
              const dayTasks = weekTasks.filter((task) => task.date === key)
              const allDone =
                dayTasks.length > 0 && dayTasks.every((task) => task.completed)
              const total = dayTasks.length
              const description = allDone
                ? `Đã hoàn thành ${total} việc`
                : `${total} việc`
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={key === selectedKey}
                  aria-current={today ? 'date' : undefined}
                  aria-label={`${date.toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' })}${today ? ', hôm nay' : ''}${tasksLoading || tasksError ? '' : ', ' + description}`}
                  onClick={() => setSelectedDate(date)}
                >
                  <span>{label}</span>
                  <time dateTime={key}>{date.getDate()}</time>
                  <span
                    className={
                      allDone ? 'schedule-count done' : 'schedule-count'
                    }
                  >
                    {allDone && <Check size={14} aria-hidden="true" />}
                    {total > 0 && (
                      <>
                        {total}
                        <span> việc</span>
                      </>
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </section>
        <section
          className="ui-card schedule-day"
          aria-label="Công việc theo ngày"
        >
          <BlockStatus
            loading={tasksLoading}
            error={tasksError}
            onRetry={() => setTasksRetryKey((key) => key + 1)}
          />
          {!tasksLoading && !tasksError && (
            <DashboardTodo
              key={selectedKey}
              selectedDateKey={selectedKey}
              selectedDateLabel={selectedDateLabel}
              tasks={weekTasks}
              onCreateTask={handleCreateTask}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
            />
          )}
        </section>
        <div className="schedule-aside">
          {!tasksError && !tasksLoading && (
            <section className="ui-card schedule-progress">
              <h2>
                <ListChecks size={21} aria-hidden="true" />
                Tiến độ trong tuần
              </h2>
              {count > 0 ? (
                <>
                  <div>
                    <span>
                      Đã xong {done}/{count} việc
                    </span>
                    <b>{Math.round((done / count) * 100)}%</b>
                  </div>
                  <progress
                    max={count}
                    value={done}
                    aria-label="Công việc đã hoàn thành trong tuần"
                  />
                </>
              ) : (
                <p>Chưa có công việc trong tuần đã chọn.</p>
              )}
            </section>
          )}
          <TodayStats key={todayKey} />
        </div>
      </div>
    </section>
  )
}

export default function DashboardPage() {
  const { user } = useAuth()
  return user ? <DashboardContent key={user.id} userId={user.id} /> : null
}
