import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, Link2Off, LockKeyhole } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { authApi } from '../api/auth'
import { ApiError } from '../api/client'
import AuthForm from '../components/AuthForm'
import PasswordField from '../components/PasswordField'
import { getUtf8ByteLength, isValidPassword } from '../utils/auth'

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [token] = useState(() => searchParams.get('token') ?? '')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState<'password' | 'confirm' | null>(
    null,
  )
  const [tokenInvalid, setTokenInvalid] = useState(false)
  const cannotReset = !token || token.length > 200 || tokenInvalid
  const passwordBytes = getUtf8ByteLength(password)

  useEffect(() => {
    // Chỉ giữ token trong bộ nhớ, xóa khỏi URL sau khi đọc.
    if (searchParams.has('token')) {
      navigate('/reset-password', { replace: true })
    }
  }, [navigate, searchParams])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading || cannotReset) return

    setError('')
    if (!isValidPassword(password)) {
      setFieldError('password')
      return
    }
    if (password !== confirmPassword) {
      setFieldError('confirm')
      return
    }

    setFieldError(null)
    setLoading(true)
    try {
      await authApi.resetPassword({ token, newPassword: password })
      setPassword('')
      setConfirmPassword('')
      navigate('/login', {
        replace: true,
        state: { passwordResetSuccess: true },
      })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INVALID_RESET_TOKEN') {
        setTokenInvalid(true)
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể đặt lại mật khẩu. Vui lòng thử lại.',
        )
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="screen" id="reset-password">
      {cannotReset ? (
        <>
          <Link2Off
            className="auth-expired-icon"
            size={32}
            aria-hidden="true"
          />
          <h1>Liên kết không hợp lệ</h1>
          <p className="sub" role="alert">
            Liên kết đặt lại mật khẩu có thể đã hết hạn hoặc đã được sử dụng.
            Hãy yêu cầu một liên kết mới để tiếp tục.
          </p>
          <Link className="ui-button ui-button-primary" to="/forgot-password">
            Yêu cầu liên kết mới
          </Link>
        </>
      ) : (
        <>
          <h1>Đặt lại mật khẩu</h1>
          <p className="sub" id="reset-hint">
            Dùng ít nhất 8 ký tự và tối đa 72 byte cho mật khẩu mới.{' '}
            <span
              className={`password-byte-count${passwordBytes > 72 ? ' is-invalid' : ''}`}
            >
              {passwordBytes}/72 byte
            </span>
          </p>
          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
          <AuthForm
            onSubmit={handleSubmit}
            loading={loading}
            label="Đặt lại mật khẩu"
            busyLabel="Đang cập nhật…"
          >
            <PasswordField
              id="resetNewPassword"
              label="Mật khẩu mới"
              icon={LockKeyhole}
              value={password}
              onChange={(value) => {
                setFieldError(null)
                setPassword(value)
              }}
              placeholder="Nhập mật khẩu mới"
              autoComplete="new-password"
              disabled={loading}
              hintId="reset-hint"
              error={
                fieldError === 'password'
                  ? 'Mật khẩu cần ít nhất 8 ký tự và tối đa 72 byte.'
                  : undefined
              }
            />

            <PasswordField
              id="resetConfirmPassword"
              label="Xác nhận mật khẩu mới"
              icon={LockKeyhole}
              value={confirmPassword}
              onChange={(value) => {
                if (fieldError === 'confirm') setFieldError(null)
                setConfirmPassword(value)
              }}
              placeholder="Nhập lại mật khẩu mới"
              autoComplete="new-password"
              disabled={loading}
              error={
                fieldError === 'confirm'
                  ? 'Mật khẩu xác nhận không khớp.'
                  : undefined
              }
            />
          </AuthForm>
        </>
      )}

      <p className="muted-center">
        <Link to="/login" inert={loading}>
          <ArrowLeft size={16} aria-hidden="true" />
          Quay lại đăng nhập
        </Link>
      </p>
    </section>
  )
}
