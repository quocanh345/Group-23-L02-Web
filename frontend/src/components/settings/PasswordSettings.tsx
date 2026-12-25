import { useState, type SubmitEvent } from 'react'

import { authApi } from '../../api/auth'
import { ApiError } from '../../api/client'
import { useAuth } from '../../context/auth-context'
import { isValidPassword, isWithin72Bytes } from '../../utils/auth'
import PasswordField from '../PasswordField'

type Field = 'currentPassword' | 'newPassword' | 'confirmPassword'
type FieldErrors = Partial<Record<Field, string>>

export default function PasswordSettings() {
  const { user, expireSession } = useAuth()

  const [values, setValues] = useState<Record<Field, string>>({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [alert, setAlert] = useState('')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  function handleChange(field: Field, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setAlert('')
    setSaved(false)
  }

  function validate(): FieldErrors {
    const { currentPassword, newPassword, confirmPassword } = values
    const result: FieldErrors = {}

    if (!currentPassword) {
      result.currentPassword = 'Vui lòng nhập mật khẩu hiện tại'
    } else if (!isWithin72Bytes(currentPassword)) {
      result.currentPassword = 'Mật khẩu không quá 72 byte'
    }

    if (!isValidPassword(newPassword)) {
      result.newPassword = 'Mật khẩu mới ít nhất 8 ký tự và tối đa 72 byte'
    } else if (newPassword === currentPassword) {
      result.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại'
    }

    if (!confirmPassword) {
      result.confirmPassword = 'Vui lòng nhập lại mật khẩu mới'
    } else if (confirmPassword !== newPassword) {
      result.confirmPassword = 'Mật khẩu xác nhận không trùng khớp'
    }

    return result
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (saving) return

    setAlert('')
    setSaved(false)

    const found = validate()
    setErrors(found)

    if (Object.keys(found).length > 0) return

    setSaving(true)

    try {
      await authApi.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      })

      setValues({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setSaved(true)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        expireSession()
        return
      }

      // Lỗi theo từng ô (ví dụ mật khẩu hiện tại không đúng) hiện dưới ô đó
      if (err instanceof ApiError) {
        const fieldErrors: FieldErrors = {}

        for (const detail of err.details) {
          if (
            detail.field === 'currentPassword' ||
            detail.field === 'newPassword'
          ) {
            fieldErrors[detail.field] = detail.message
          }
        }

        if (Object.keys(fieldErrors).length > 0) {
          setErrors(fieldErrors)
          return
        }
      }

      setAlert(
        err instanceof Error
          ? err.message
          : 'Không đổi được mật khẩu, vui lòng thử lại',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      className="settings-card"
      aria-labelledby="settings-password-title"
    >
      <h2 id="settings-password-title">Đổi mật khẩu</h2>
      <p className="settings-hint">
        Mật khẩu mới có ít nhất 8 ký tự và khác mật khẩu hiện tại.
      </p>

      <form onSubmit={handleSubmit} noValidate>
        {/* Giúp trình quản lý mật khẩu biết đang đổi mật khẩu của tài khoản nào */}
        <input
          type="email"
          name="username"
          autoComplete="username"
          value={user?.email ?? ''}
          readOnly
          hidden
        />

        <PasswordField
          id="settings-current-password"
          label="Mật khẩu hiện tại"
          placeholder="Nhập mật khẩu hiện tại"
          autoComplete="current-password"
          value={values.currentPassword}
          onChange={(value) => handleChange('currentPassword', value)}
          disabled={saving}
          error={errors.currentPassword}
        />

        <PasswordField
          id="settings-new-password"
          label="Mật khẩu mới"
          placeholder="Ít nhất 8 ký tự"
          autoComplete="new-password"
          value={values.newPassword}
          onChange={(value) => handleChange('newPassword', value)}
          disabled={saving}
          error={errors.newPassword}
        />

        <PasswordField
          id="settings-confirm-password"
          label="Xác nhận mật khẩu mới"
          placeholder="Nhập lại mật khẩu mới"
          autoComplete="new-password"
          value={values.confirmPassword}
          onChange={(value) => handleChange('confirmPassword', value)}
          disabled={saving}
          error={errors.confirmPassword}
        />

        {alert && (
          <p role="alert" className="status-error">
            {alert}
          </p>
        )}

        <div className="settings-actions">
          <button type="submit" className="settings-primary" disabled={saving}>
            {saving ? 'Đang đổi...' : 'Đổi mật khẩu'}
          </button>

          {saved && (
            <p role="status" className="settings-success">
              Đã đổi mật khẩu. Lần đăng nhập sau hãy dùng mật khẩu mới.
            </p>
          )}
        </div>
      </form>
    </section>
  )
}
