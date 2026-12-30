import { useRef, useState, type SubmitEvent } from 'react'
import { ApiError } from '../api/client'
import { subjectsApi } from '../api/subjects'
import type { Subject } from '../api/types'

interface SubjectFormProps {
  subject?: Subject | null
  onSuccess: () => void
  onCancel: () => void
}

export default function SubjectForm({
  subject,
  onSuccess,
  onCancel,
}: SubjectFormProps) {
  const nameInput = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(subject?.name ?? '')
  const [nameError, setNameError] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const isEditing = Boolean(subject)

  function showNameError(message: string) {
    setNameError(message)
    requestAnimationFrame(() => nameInput.current?.focus())
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return

    setError('')
    setNameError('')

    const data = { name: name.trim() }
    if (!data.name || data.name.length > 150) {
      showNameError('Tên môn học phải từ 1 đến 150 ký tự')
      return
    }

    setLoading(true)

    try {
      if (subject) {
        await subjectsApi.update(subject.id, data)
      } else {
        await subjectsApi.create(data)
      }

      onSuccess()
    } catch (err) {
      const detail =
        err instanceof ApiError
          ? err.details.find((item) => item.field === 'name')
          : undefined
      if (detail) {
        showNameError(detail.message)
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Đã xảy ra lỗi, vui lòng thử lại',
        )
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <form
      className="library-form"
      onSubmit={handleSubmit}
      aria-busy={loading}
      noValidate
    >
      <div className="field">
        <label htmlFor="subjectName">Tên môn học</label>
        <input
          ref={nameInput}
          id="subjectName"
          className="ui-input"
          aria-describedby={nameError ? 'subject-name-error' : undefined}
          type="text"
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            setNameError('')
          }}
          placeholder="Ví dụ: Mạng máy tính"
          maxLength={150}
          disabled={loading}
          required
          aria-invalid={Boolean(nameError)}
        />
        {nameError && (
          <p id="subject-name-error" className="field-error" role="alert">
            {nameError}
          </p>
        )}
      </div>

      {error && (
        <p className="status-error" role="alert">
          {error}
        </p>
      )}

      <div className="library-actions">
        <button
          className="ui-button ui-button-ghost"
          type="button"
          onClick={onCancel}
          disabled={loading}
        >
          Hủy
        </button>

        <button
          className="ui-button ui-button-primary"
          type="submit"
          disabled={loading}
        >
          {loading ? 'Đang lưu...' : isEditing ? 'Lưu thay đổi' : 'Tạo môn học'}
        </button>
      </div>
    </form>
  )
}
