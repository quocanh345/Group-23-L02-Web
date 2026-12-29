import { useState, type FormEvent } from 'react'
import ConfirmDialog from './ConfirmDialog'
import type { StudyTask } from '../api/types'

export type TodoTask = StudyTask

type DashboardTodoProps = {
  selectedDateKey: string
  selectedDateLabel: string
  tasks: TodoTask[]
  loading?: boolean
  onCreateTask: (input: {
    date: string
    title: string
    time: string
  }) => Promise<boolean>
  onUpdateTask: (
    id: number,
    input: { title?: string; time?: string; completed?: boolean },
  ) => Promise<boolean>
  onDeleteTask: (id: number) => Promise<boolean>
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

// Ô type="time" trả về chuỗi rỗng khi giờ trống hoặc nhập chưa đủ
function getTaskError(title: string, time: string): string {
  if (!title.trim()) return 'Vui lòng nhập nội dung công việc.'
  if (!TIME_PATTERN.test(time)) return 'Vui lòng nhập đủ giờ và phút.'
  return ''
}

export default function DashboardTodo({
  selectedDateKey,
  selectedDateLabel,
  tasks,
  loading = false,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
}: DashboardTodoProps) {
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<TodoTask | null>(null)

  const [newTitle, setNewTitle] = useState('')
  const [newTime, setNewTime] = useState('')

  const [editTitle, setEditTitle] = useState('')
  const [editTime, setEditTime] = useState('')

  // Lỗi của form đang mở (thêm và sửa không mở cùng lúc)
  const [error, setError] = useState('')

  const dayTasks = tasks
    .filter((task) => task.date === selectedDateKey)
    .sort((a, b) => a.time.localeCompare(b.time))

  const completedCount = dayTasks.filter((task) => task.completed).length

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return

    const taskError = getTaskError(newTitle, newTime)
    setError(taskError)
    if (taskError) return

    setSubmitting(true)
    const ok = await onCreateTask({
      date: selectedDateKey,
      title: newTitle.trim(),
      time: newTime,
    })
    setSubmitting(false)

    if (ok) {
      setNewTitle('')
      setNewTime('')
      setAdding(false)
    }
  }

  function startEditing(task: TodoTask) {
    setAdding(false)
    setError('')
    setEditingId(task.id)
    setEditTitle(task.title)
    setEditTime(task.time)
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>, id: number) {
    event.preventDefault()
    if (submitting) return

    const taskError = getTaskError(editTitle, editTime)
    setError(taskError)
    if (taskError) return

    setSubmitting(true)
    const ok = await onUpdateTask(id, {
      title: editTitle.trim(),
      time: editTime,
    })
    setSubmitting(false)

    if (ok) {
      setEditingId(null)
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete || submitting) return

    setSubmitting(true)
    const ok = await onDeleteTask(pendingDelete.id)
    setSubmitting(false)

    if (ok) {
      setEditingId(null)
      setPendingDelete(null)
    }
  }

  return (
    <div className="dashboard-todo">
      <div className="dashboard-todo-heading">
        <div>
          <h3>{selectedDateLabel}</h3>
          <p>
            {dayTasks.length > 0
              ? `Hoàn thành ${completedCount}/${dayTasks.length} công việc (đồng bộ theo tài khoản)`
              : 'Danh sách công việc của ngày đã chọn (đồng bộ theo tài khoản)'}
          </p>
        </div>

        {!adding && (
          <button
            type="button"
            className="dashboard-todo-add-button"
            onClick={() => {
              setEditingId(null)
              setError('')
              setAdding(true)
            }}
          >
            + Thêm công việc
          </button>
        )}
      </div>

      {loading && dayTasks.length === 0 ? (
        <div className="ux-skeleton-lines" role="status">
          <div className="ux-skeleton-line w-75" />
          <div className="ux-skeleton-line w-60" />
        </div>
      ) : (
        dayTasks.length === 0 &&
        !adding && (
          <div className="dashboard-empty">
            <span className="dashboard-empty-icon">✓</span>
            <h4>Chưa có công việc nào</h4>
            <p>Thêm công việc đầu tiên cho ngày này nhé!</p>
          </div>
        )
      )}

      <div className="dashboard-todo-list">
        {dayTasks.map((task) => (
          <div className="dashboard-todo-item" key={task.id}>
            <button
              type="button"
              className={[
                'dashboard-todo-check',
                task.completed ? 'completed' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-label={
                task.completed
                  ? `Đánh dấu chưa hoàn thành: ${task.title}`
                  : `Đánh dấu hoàn thành: ${task.title}`
              }
              aria-pressed={task.completed}
              onClick={() =>
                void onUpdateTask(task.id, { completed: !task.completed })
              }
            >
              {task.completed ? '✓' : ''}
            </button>

            <div className="dashboard-todo-content">
              {editingId === task.id ? (
                <form
                  className="dashboard-todo-editor"
                  onSubmit={(event) => void saveEdit(event, task.id)}
                  noValidate
                >
                  <input
                    type="text"
                    value={editTitle}
                    disabled={submitting}
                    onChange={(event) => {
                      setEditTitle(event.target.value)
                      setError('')
                    }}
                    aria-label="Sửa nội dung công việc"
                    maxLength={300}
                    autoFocus
                  />

                  <div className="dashboard-todo-editor-bottom">
                    <span>◷</span>
                    <input
                      className="dashboard-todo-time-input"
                      type="time"
                      value={editTime}
                      disabled={submitting}
                      onChange={(event) => {
                        setEditTime(event.target.value)
                        setError('')
                      }}
                      aria-label="Sửa thời gian"
                    />

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setEditingId(null)}
                    >
                      Hủy
                    </button>

                    <button type="submit" disabled={submitting}>
                      {submitting ? 'Đang lưu...' : 'Lưu'}
                    </button>
                  </div>

                  {error && (
                    <p className="dashboard-todo-error" role="alert">
                      {error}
                    </p>
                  )}
                </form>
              ) : (
                <button
                  type="button"
                  className="dashboard-todo-text-button"
                  onClick={() => startEditing(task)}
                >
                  <span
                    className={
                      task.completed
                        ? 'dashboard-todo-title completed'
                        : 'dashboard-todo-title'
                    }
                  >
                    {task.title}
                  </span>

                  <span className="dashboard-todo-time">◷ {task.time}</span>
                </button>
              )}
            </div>

            {editingId === task.id && (
              <button
                type="button"
                className="dashboard-todo-delete"
                aria-label={`Xóa ${task.title}`}
                title="Xóa công việc"
                disabled={submitting}
                onClick={() => setPendingDelete(task)}
              >
                −
              </button>
            )}
          </div>
        ))}
      </div>

      {adding && (
        <form
          className="dashboard-todo-add-form"
          onSubmit={(event) => void addTask(event)}
          noValidate
        >
          <input
            type="text"
            placeholder="Nhập nội dung công việc..."
            value={newTitle}
            disabled={submitting}
            onChange={(event) => {
              setNewTitle(event.target.value)
              setError('')
            }}
            maxLength={300}
            aria-label="Tên công việc mới"
            autoFocus
          />

          <div className="dashboard-todo-editor-bottom">
            <span>◷</span>

            <input
              className="dashboard-todo-time-input"
              type="time"
              value={newTime}
              disabled={submitting}
              onChange={(event) => {
                setNewTime(event.target.value)
                setError('')
              }}
              aria-label="Thời gian công việc mới"
            />

            <button
              type="button"
              disabled={submitting}
              onClick={() => setAdding(false)}
            >
              Hủy
            </button>

            <button type="submit" disabled={submitting}>
              {submitting ? 'Đang lưu...' : 'Lưu'}
            </button>
          </div>

          {error && (
            <p className="dashboard-todo-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Xóa công việc học tập?"
        description={
          pendingDelete
            ? `Bạn có chắc muốn xóa công việc "${pendingDelete.title}" lúc ${pendingDelete.time}?`
            : undefined
        }
        confirmLabel="Xóa công việc"
        cancelLabel="Giữ lại"
        tone="danger"
        loading={submitting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  )
}
