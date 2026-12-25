import { useState, type SubmitEvent } from 'react'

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
      className="settings-card settings-card-wide"
      aria-labelledby="settings-profile-title"
    >
      <h2 id="settings-profile-title">Thông tin hồ sơ</h2>
      <p className="settings-hint">
        Tên hiển thị xuất hiện trên header và trong các trang của bạn.
      </p>

      <form onSubmit={handleSubmit} noValidate>
        <div className="settings-fields">
          <div className="field">
            <label htmlFor="settings-full-name">Tên hiển thị</label>
            <input
              id="settings-full-name"
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(event) => handleChange(event.target.value)}
              disabled={saving}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'settings-full-name-error' : undefined}
            />
            {error && (
              <p id="settings-full-name-error" className="field-error">
                {error}
              </p>
            )}
          </div>

          <div className="field">
            <label htmlFor="settings-email">Email</label>
            <input
              id="settings-email"
              type="email"
              value={user.email}
              readOnly
              aria-describedby="settings-email-hint"
            />
            <p id="settings-email-hint" className="field-hint">
              Email dùng để đăng nhập nên không đổi được.
            </p>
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
            className="settings-primary"
            disabled={saving || !changed}
          >
            {saving ? 'Đang lưu...' : 'Lưu tên hiển thị'}
          </button>

          {changed && !saving && (
            <button
              type="button"
              className="settings-secondary"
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
