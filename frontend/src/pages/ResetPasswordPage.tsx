import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { authApi } from '../api/auth'
import { ApiError } from '../api/client'
import PasswordField from '../components/PasswordField'

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  // Token chỉ giữ trong bộ nhớ component.
  const [token] = useState(() => searchParams.get('token') ?? '')

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [tokenInvalid, setTokenInvalid] = useState(false)

  useEffect(() => {
    // Xóa token khỏi địa chỉ trên thanh URL sau khi đã đọc.
    // Không lưu token vào localStorage/sessionStorage.
    if (searchParams.has('token')) {
      navigate('/reset-password', { replace: true })
    }
  }, [navigate, searchParams])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading || tokenInvalid) return

    setError('')

    if (!token || token.length > 200) {
      setTokenInvalid(true)
      setError('Liên kết đặt lại mật khẩu không hợp lệ.')
      return
    }

    if (password.length < 8 || new TextEncoder().encode(password).length > 72) {
      setError('Mật khẩu phải có ít nhất 8 ký tự và tối đa 72 byte.')
      return
    }

    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.')
      return
    }

    setLoading(true)

    try {
      await authApi.resetPassword({
        token,
        newPassword: password,
      })

      setPassword('')
      setConfirmPassword('')

      navigate('/login', {
        replace: true,
        state: { passwordResetSuccess: true },
      })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'INVALID_RESET_TOKEN') {
        setTokenInvalid(true)
        setError('Liên kết đã hết hạn, không hợp lệ hoặc đã được sử dụng.')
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

  const cannotReset = !token || token.length > 200 || tokenInvalid

  return (
    <section className="screen" id="reset-password">
      <p className="kicker">BẢO MẬT TÀI KHOẢN</p>
      <h2>Đặt lại mật khẩu</h2>

      <p className="sub">Nhập mật khẩu mới để tiếp tục sử dụng EduQuiz.</p>

      {error && (
        <div className="alert show" role="alert">
          {error}
        </div>
      )}

      {cannotReset ? (
        <div className="password-reset-expired">
          <p>
            Liên kết đặt lại mật khẩu không còn sử dụng được. Bạn có thể yêu cầu
            một liên kết mới.
          </p>

          <Link to="/forgot-password">Yêu cầu liên kết mới</Link>
        </div>
      ) : (
        <form onSubmit={(event) => void handleSubmit(event)} noValidate>
          <PasswordField
            id="resetNewPassword"
            label="Mật khẩu mới"
            value={password}
            onChange={setPassword}
            placeholder="Nhập mật khẩu mới"
            autoComplete="new-password"
            disabled={loading}
          />

          <PasswordField
            id="resetConfirmPassword"
            label="Xác nhận mật khẩu mới"
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Nhập lại mật khẩu mới"
            autoComplete="new-password"
            disabled={loading}
          />

          <p className="info">
            Mật khẩu tối thiểu 8 ký tự, tối đa 72 byte. Hai ô mật khẩu phải
            trùng nhau.
          </p>

          <button type="submit" className="primary" disabled={loading}>
            {loading ? 'Đang cập nhật...' : 'Đặt lại mật khẩu'}
          </button>
        </form>
      )}

      <p className="muted-center">
        <Link to="/login">← Quay lại đăng nhập</Link>
      </p>
    </section>
  )
}
