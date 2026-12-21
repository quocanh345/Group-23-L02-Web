import { useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'

export type TodoTask = {
  id: string
  date: string
  title: string
  time: string
  completed: boolean
}

type DashboardTodoProps = {
  selectedDateKey: string
  tasks: TodoTask[]
  setTasks: Dispatch<SetStateAction<TodoTask[]>>
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

export default function DashboardTodo({
  selectedDateKey,
  tasks,
  setTasks,
}: DashboardTodoProps) {
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [newTitle, setNewTitle] = useState('')
  const [newTime, setNewTime] = useState('')

  const [editTitle, setEditTitle] = useState('')
  const [editTime, setEditTime] = useState('')

  const dayTasks = tasks
    .filter((task) => task.date === selectedDateKey)
    .sort((a, b) => a.time.localeCompare(b.time))

  function addTask() {
    if (!newTitle.trim() || !TIME_PATTERN.test(newTime)) return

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
    setEditingId(task.id)
    setEditTitle(task.title)
    setEditTime(task.time)
  }

  function saveEdit(id: string) {
    if (!editTitle.trim() || !TIME_PATTERN.test(editTime)) return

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
                <div className="dashboard-todo-editor">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(event) => setEditTitle(event.target.value)}
                    aria-label="Sửa nội dung công việc"
                    maxLength={300}
                    autoFocus
                  />

                  <div className="dashboard-todo-editor-bottom">
                    <span>◷</span>
                    <input
                      className="dashboard-todo-time-input"
                      type="text"
                      inputMode="numeric"
                      placeholder="00:00"
                      value={editTime}
                      onChange={(event) => setEditTime(event.target.value)}
                      maxLength={5}
                      aria-label="Sửa thời gian"
                    />

                    <button type="button" onClick={() => setEditingId(null)}>
                      Hủy
                    </button>

                    <button
                      type="button"
                      disabled={
                        !editTitle.trim() || !TIME_PATTERN.test(editTime)
                      }
                      onClick={() => saveEdit(task.id)}
                    >
                      Lưu
                    </button>
                  </div>
                </div>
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

      {adding ? (
        <div className="dashboard-todo-add-form">
          <input
            type="text"
            placeholder="Nhập nội dung công việc..."
            value={newTitle}
            onChange={(event) => setNewTitle(event.target.value)}
            maxLength={300}
            aria-label="Tên công việc mới"
            autoFocus
          />

          <div className="dashboard-todo-editor-bottom">
            <span>◷</span>

            <input
              className="dashboard-todo-time-input"
              type="text"
              inputMode="numeric"
              placeholder="00:00"
              value={newTime}
              onChange={(event) => setNewTime(event.target.value)}
              maxLength={5}
              aria-label="Thời gian công việc mới"
            />

            <button type="button" onClick={() => setAdding(false)}>
              Hủy
            </button>

            <button
              type="button"
              disabled={!newTitle.trim() || !TIME_PATTERN.test(newTime)}
              onClick={addTask}
            >
              Lưu
            </button>
          </div>

          {newTime && !TIME_PATTERN.test(newTime) && (
            <p className="dashboard-todo-error">
              Thời gian phải theo định dạng HH:mm (00:00–23:59).
            </p>
          )}
        </div>
      ) : (
        <button
          type="button"
          className="dashboard-todo-add-button"
          onClick={() => {
            setEditingId(null)
            setAdding(true)
          }}
        >
          + Thêm công việc
        </button>
      )}
    </div>
  )
}
