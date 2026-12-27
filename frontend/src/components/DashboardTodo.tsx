import { useState } from 'react'
import type { Dispatch, FormEvent, SetStateAction } from 'react'

export type TodoTask = {
  id: string
  date: string
  title: string
  time: string
  completed: boolean
}

type DashboardTodoProps = {
  selectedDateKey: string
  selectedDateLabel: string
  tasks: TodoTask[]
  setTasks: Dispatch<SetStateAction<TodoTask[]>>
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
  setTasks,
}: DashboardTodoProps) {
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [newTitle, setNewTitle] = useState('')
  const [newTime, setNewTime] = useState('')

  const [editTitle, setEditTitle] = useState('')
  const [editTime, setEditTime] = useState('')

  // Lỗi của form đang mở (thêm và sửa không mở cùng lúc)
  const [error, setError] = useState('')

  const dayTasks = tasks
    .filter((task) => task.date === selectedDateKey)
    .sort((a, b) => a.time.localeCompare(b.time))

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const taskError = getTaskError(newTitle, newTime)
    setError(taskError)
    if (taskError) return

    setTasks((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        date: selectedDateKey,
        title: newTitle.trim(),
        time: newTime,
        completed: false,
      },
    ])

    setNewTitle('')
    setNewTime('')
    setAdding(false)
  }

  function toggleCompleted(id: string) {
    setTasks((current) =>
      current.map((task) =>
        task.id === id ? { ...task, completed: !task.completed } : task,
      ),
    )
  }

  function startEditing(task: TodoTask) {
    setAdding(false)
    setError('')
    setEditingId(task.id)
    setEditTitle(task.title)
    setEditTime(task.time)
  }

  function saveEdit(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault()

    const taskError = getTaskError(editTitle, editTime)
    setError(taskError)
    if (taskError) return

    setTasks((current) =>
      current.map((task) =>
        task.id === id
          ? {
              ...task,
              title: editTitle.trim(),
              time: editTime,
            }
          : task,
      ),
    )

    setEditingId(null)
  }

  function deleteTask(id: string) {
    const confirmed = window.confirm('Bạn có chắc muốn xóa công việc này?')

    if (!confirmed) return

    setTasks((current) => current.filter((task) => task.id !== id))
    setEditingId(null)
  }

  return (
    <div className="dashboard-todo">
      <div className="dashboard-todo-heading">
        <div>
          <h3>{selectedDateLabel}</h3>
          <p>Danh sách công việc của ngày đã chọn</p>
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
      {dayTasks.length === 0 && !adding && (
        <div className="dashboard-empty">
          <span className="dashboard-empty-icon">✓</span>
          <h4>Chưa có công việc nào</h4>
          <p>Thêm công việc đầu tiên cho ngày này nhé!</p>
        </div>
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
              onClick={() => toggleCompleted(task.id)}
            >
              {task.completed ? '✓' : ''}
            </button>

            <div className="dashboard-todo-content">
              {editingId === task.id ? (
                <form
                  className="dashboard-todo-editor"
                  onSubmit={(event) => saveEdit(event, task.id)}
                  noValidate
                >
                  <input
                    type="text"
                    value={editTitle}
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
                      onChange={(event) => {
                        setEditTime(event.target.value)
                        setError('')
                      }}
                      aria-label="Sửa thời gian"
                    />

                    <button type="button" onClick={() => setEditingId(null)}>
                      Hủy
                    </button>

                    <button type="submit">Lưu</button>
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
                onClick={() => deleteTask(task.id)}
              >
                −
              </button>
            )}
          </div>
        ))}
      </div>

      {adding && (
        <form className="dashboard-todo-add-form" onSubmit={addTask} noValidate>
          <input
            type="text"
            placeholder="Nhập nội dung công việc..."
            value={newTitle}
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
              onChange={(event) => {
                setNewTime(event.target.value)
                setError('')
              }}
              aria-label="Thời gian công việc mới"
            />

            <button type="button" onClick={() => setAdding(false)}>
              Hủy
            </button>

            <button type="submit">Lưu</button>
          </div>

          {error && (
            <p className="dashboard-todo-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  )
}
