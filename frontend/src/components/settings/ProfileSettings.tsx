import { useRef, useState, type SubmitEvent } from 'react'
import { UserRound, LockKeyhole } from 'lucide-react'

import { authApi } from '../../api/auth'
import { ApiError } from '../../api/client'
import { useAuth } from '../../context/auth-context'
import { isValidFullName } from '../../utils/auth'

export default function ProfileSettings() {
  const { user, updateUser, expireSession } = useAuth()

  const [fullName, setFullName] = useState(user?.fullName ?? '')
  const [error, setError] = useState('')
  const [alert, setAlert] = useState('')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const nameInput = useRef<HTMLInputElement>(null)

  // ProtectedRoute đã chặn trường hợp chưa đăng nhập
  if (!user) return null

  const name = fullName.trim()
  const changed = name !== user.fullName

  function handleChange(value: string) {
    setFullName(value)
    setError('')
    setAlert('')
    setSaved(false)
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (saving || !changed) return

    setAlert('')
    setSaved(false)

    if (!isValidFullName(name)) {
      setError('Tên hiển thị phải từ 1 đến 100 ký tự')
      nameInput.current?.focus()
      return
    }

    setSaving(true)

    try {
      const response = await authApi.updateMe({ fullName: name })

      updateUser(response.data)
      setFullName(response.data.fullName)
      setSaved(true)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        expireSession()
        return
      }

      const detail =
        err instanceof ApiError
          ? err.details.find((item) => item.field === 'fullName')
          : undefined

      if (detail) {
        setError(detail.message)
        requestAnimationFrame(() => nameInput.current?.focus())
      } else {
        setAlert(
          err instanceof Error
            ? err.message
            : 'Không lưu được tên hiển thị, vui lòng thử lại',
        )
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      className="ui-card settings-card settings-card-wide"
      aria-labelledby="settings-profile-title"
    >
      <h2 id="settings-profile-title">
        <span className="study-icon">
          <UserRound size={21} aria-hidden="true" />
        </span>
        Thông tin hồ sơ
      </h2>

      <form onSubmit={handleSubmit} noValidate aria-busy={saving}>
        <div className="settings-fields">
          <div className="field">
            <label htmlFor="settings-full-name">Tên hiển thị</label>
            <input
              id="settings-full-name"
              ref={nameInput}
              className="ui-input"
              type="text"
              maxLength={100}
              required
              autoComplete="name"
              value={fullName}
              onChange={(event) => handleChange(event.target.value)}
              disabled={saving}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'settings-full-name-error' : undefined}
            />
            {error && (
              <p
                id="settings-full-name-error"
                className="field-error"
                role="alert"
              >
                {error}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="settings-email">
              Email{' '}
              <span id="settings-email-hint">
                <LockKeyhole size={13} aria-hidden="true" /> Chỉ đọc
              </span>
            </label>
            <input
              id="settings-email"
              className="ui-input"
              type="email"
              value={user.email}
              readOnly
            />
          </div>
        </div>

        {alert && (
          <p role="alert" className="status-error">
            {alert}
          </p>
        )}

        <div className="settings-actions">
          <button
            type="submit"
            className="ui-button ui-button-primary"
            disabled={saving || !changed}
          >
            {saving ? 'Đang lưu…' : 'Lưu tên hiển thị'}
          </button>

          {changed && !saving && (
            <button
              type="button"
              className="ui-button ui-button-secondary"
              onClick={() => handleChange(user.fullName)}
            >
              Hủy thay đổi
            </button>
          )}

          {saved && (
            <p role="status" className="settings-success">
              Đã lưu tên hiển thị.
            </p>
          )}
        </div>
      </form>
    </section>
  )
}
