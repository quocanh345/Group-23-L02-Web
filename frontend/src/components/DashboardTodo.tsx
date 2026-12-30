import { useRef, useState, type SubmitEvent } from 'react'
import {
  CalendarPlus,
  Circle,
  CircleCheck,
  Clock,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import ConfirmDialog from './ConfirmDialog'
import type { StudyTask } from '../api/types'

export type TodoTask = StudyTask

type DashboardTodoProps = {
  selectedDateKey: string
  selectedDateLabel: string
  tasks: TodoTask[]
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

type Editor = { id?: number; title: string; time: string }

export default function DashboardTodo({
  selectedDateKey,
  selectedDateLabel,
  tasks,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
}: DashboardTodoProps) {
  const [editor, setEditor] = useState<Editor | null>(null)
  const [invalid, setInvalid] = useState<'title' | 'time' | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<TodoTask | null>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLButtonElement | null>(null)
  const dayTasks = tasks
    .filter((task) => task.date === selectedDateKey)
    .sort((a, b) => a.time.localeCompare(b.time))
  const completed = dayTasks.filter((task) => task.completed).length

  function openEditor(trigger: HTMLButtonElement, task?: TodoTask) {
    previousFocus.current = trigger
    setInvalid(null)
    setEditor({
      id: task?.id,
      title: task?.title ?? '',
      time: task?.time ?? '',
    })
  }
  function closeEditor() {
    setEditor(null)
    requestAnimationFrame(() => previousFocus.current?.focus())
  }
  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor || submitting) return
    const title = editor.title.trim()
    const time = editor.time
    const field = !title
      ? 'title'
      : !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
        ? 'time'
        : null
    setInvalid(field)
    if (field) {
      event.currentTarget
        .querySelector<HTMLInputElement>(`[name="${field}"]`)
        ?.focus()
      return
    }
    setSubmitting(true)
    const ok =
      editor.id === undefined
        ? await onCreateTask({ date: selectedDateKey, title, time })
        : await onUpdateTask(editor.id, { title, time })
    setSubmitting(false)
    if (ok) closeEditor()
  }
  async function toggleTask(task: TodoTask) {
    if (submitting) return
    setSubmitting(true)
    await onUpdateTask(task.id, { completed: !task.completed })
    setSubmitting(false)
  }
  async function handleConfirmDelete() {
    if (!pendingDelete || submitting) return
    setSubmitting(true)
    const ok = await onDeleteTask(pendingDelete.id)
    setSubmitting(false)
    setPendingDelete(null)
    if (ok) requestAnimationFrame(() => addButton.current?.focus())
  }

  return (
    <>
      <div className="study-card-heading">
        <div>
          <h2>{selectedDateLabel}</h2>
          <p className="schedule-summary" role="status">
            {dayTasks.length
              ? `Đã hoàn thành ${completed}/${dayTasks.length} công việc`
              : 'Chưa có công việc'}
          </p>
        </div>
        <button
          type="button"
          className="ui-button ui-button-primary"
          ref={addButton}
          disabled={submitting || !!editor}
          onClick={(event) => openEditor(event.currentTarget)}
        >
          <Plus size={18} aria-hidden="true" />
          Thêm công việc
        </button>
      </div>

      {editor && (
        <form
          className="task-editor"
          onSubmit={handleSubmit}
          noValidate
          aria-busy={submitting}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !submitting) closeEditor()
          }}
        >
          <label>
            {editor.id === undefined
              ? 'Tên công việc mới'
              : 'Sửa nội dung công việc'}
            <input
              autoFocus
              className="ui-input"
              name="title"
              type="text"
              required
              maxLength={300}
              placeholder="Ví dụ, ôn tập chương 1"
              value={editor.title}
              disabled={submitting}
              aria-invalid={invalid === 'title'}
              aria-describedby={invalid === 'title' ? 'task-error' : undefined}
              onChange={(event) => {
                setEditor({ ...editor, title: event.target.value })
                if (invalid === 'title') setInvalid(null)
              }}
            />
          </label>
          <label>
            Thời gian
            <input
              className="ui-input"
              name="time"
              type="time"
              required
              value={editor.time}
              disabled={submitting}
              aria-invalid={invalid === 'time'}
              aria-describedby={invalid === 'time' ? 'task-error' : undefined}
              onChange={(event) => {
                setEditor({ ...editor, time: event.target.value })
                if (invalid === 'time') setInvalid(null)
              }}
            />
          </label>
          {invalid && (
            <p className="field-error" id="task-error" role="alert">
              {invalid === 'title'
                ? 'Vui lòng nhập nội dung công việc.'
                : 'Vui lòng nhập đủ giờ và phút.'}
            </p>
          )}
          <div>
            <button
              type="button"
              className="ui-button ui-button-ghost"
              onClick={closeEditor}
              disabled={submitting}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="ui-button ui-button-primary"
              disabled={submitting}
            >
              {submitting ? 'Đang lưu…' : 'Lưu'}
            </button>
          </div>
        </form>
      )}
      {!dayTasks.length && !editor && (
        <div className="schedule-empty">
          <CalendarPlus size={34} aria-hidden="true" />
          <h3>Lên kế hoạch cho ngày này</h3>
          <p>Thêm một công việc và chọn giờ bắt đầu.</p>
        </div>
      )}

      <ul className="task-list">
        {dayTasks.map((task) => {
          const CheckIcon = task.completed ? CircleCheck : Circle
          return (
            <li key={task.id} className={task.completed ? 'is-done' : ''}>
              <button
                className="app-icon-btn task-check"
                type="button"
                aria-pressed={task.completed}
                aria-label={`${task.completed ? 'Đánh dấu chưa hoàn thành' : 'Đánh dấu hoàn thành'}: ${task.title}`}
                aria-disabled={submitting || !!editor}
                onClick={() => {
                  if (!editor) void toggleTask(task)
                }}
              >
                <CheckIcon size={23} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="task-edit"
                disabled={submitting || !!editor}
                aria-label={`Sửa ${task.title}, ${task.time}`}
                title="Sửa công việc"
                onClick={(event) => openEditor(event.currentTarget, task)}
              >
                <time dateTime={task.time}>
                  <Clock size={15} aria-hidden="true" />
                  {task.time}
                </time>
                <span>{task.title}</span>
                <Pencil size={17} aria-hidden="true" />
              </button>
              <button
                className="app-icon-btn task-delete"
                type="button"
                aria-label={`Xóa ${task.title}`}
                title="Xóa công việc"
                disabled={submitting || !!editor}
                onClick={() => setPendingDelete(task)}
              >
                <Trash2 size={18} aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ul>
      <ConfirmDialog
        open={!!pendingDelete}
        title="Xóa công việc học tập?"
        description={
          pendingDelete
            ? `Bạn muốn xóa “${pendingDelete.title}” lúc ${pendingDelete.time}?`
            : undefined
        }
        confirmLabel="Xóa công việc"
        cancelLabel="Giữ lại"
        tone="danger"
        loading={submitting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </>
  )
}
