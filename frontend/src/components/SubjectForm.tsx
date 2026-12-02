import { useState, type SubmitEvent } from 'react'
import { ApiError } from '../api/client'
import { subjectsApi, type SubjectInput } from '../api/subjects'
import type { Subject } from '../api/types'

interface SubjectFormProps {
  subject?: Subject | null
  onSuccess: () => void
  onCancel: () => void
}

type FieldErrors = {
  name?: string
  description?: string
}

export default function SubjectForm({
  subject,
  onSuccess,
  onCancel,
}: SubjectFormProps) {
  const [name, setName] = useState(subject?.name ?? '')
  const [description, setDescription] = useState(subject?.description ?? '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  const isEditing = Boolean(subject)

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return

    setError('')
    setFieldErrors({})

    const normalizedName = name.trim()
    const errors: FieldErrors = {}

    if (normalizedName.length < 1 || normalizedName.length > 150) {
      errors.name = 'Tên môn học phải từ 1 đến 150 ký tự'
    }

    if (description.length > 2000) {
      errors.description = 'Mô tả tối đa 2000 ký tự'
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    const data: SubjectInput = {
      name: normalizedName,
      description: description.trim() || null,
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
      if (err instanceof ApiError) {
        const errors: FieldErrors = {}

        for (const detail of err.details) {
          if (detail.field === 'name' || detail.field === 'description') {
            errors[detail.field] = detail.message
          }
        }

        setFieldErrors(errors)
        setError(err.message)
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
    <div className="subject-form-wrapper">
      <form className="subject-form" onSubmit={handleSubmit} noValidate>
        <h2>{isEditing ? 'Chỉnh sửa môn học' : 'Tạo môn học mới'}</h2>

        <div className="field">
          <label htmlFor="subjectName">Tên môn học</label>
          <input
            id="subjectName"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ví dụ: Mạng máy tính"
            maxLength={150}
            disabled={loading}
            required
            aria-invalid={Boolean(fieldErrors.name)}
          />
          {fieldErrors.name && (
            <p className="field-error" role="alert">
              {fieldErrors.name}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="subjectDescription">Mô tả</label>
          <textarea
            id="subjectDescription"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Nhập mô tả môn học (không bắt buộc)"
            maxLength={2000}
            rows={4}
            disabled={loading}
            aria-invalid={Boolean(fieldErrors.description)}
          />
          {fieldErrors.description && (
            <p className="field-error" role="alert">
              {fieldErrors.description}
            </p>
          )}
        </div>

        {error && (
          <p className="status-error" role="alert">
            {error}
          </p>
        )}

        <div className="subject-form-actions">
          <button type="button" onClick={onCancel} disabled={loading}>
            Hủy
          </button>

          <button type="submit" disabled={loading}>
            {loading
              ? 'Đang lưu...'
              : isEditing
                ? 'Lưu thay đổi'
                : 'Tạo môn học'}
          </button>
        </div>
      </form>
    </div>
  )
}
