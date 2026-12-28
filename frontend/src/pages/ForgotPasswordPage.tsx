import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { authApi } from '../api/auth'
import { ApiError } from '../api/client'

const COOLDOWN_SECONDS = 60

const SUCCESS_MESSAGE =
  'Chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. Vui lòng kiểm tra hộp thư'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    if (secondsLeft <= 0) return

    const timer = window.setTimeout(() => {
      setSecondsLeft((value) => Math.max(0, value - 1))
    }, 1000)

    return () => window.clearTimeout(timer)
  }, [secondsLeft])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (loading || secondsLeft > 0) return

    const normalizedEmail = email.trim().toLowerCase()

    if (
      normalizedEmail.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      setError('Vui lòng nhập địa chỉ email hợp lệ.')
      setSuccess(false)
      return
    }

    setLoading(true)
    setError('')

    try {
      await authApi.forgotPassword({ email: normalizedEmail })
      setSuccess(true)
      setSecondsLeft(COOLDOWN_SECONDS)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TOO_MANY_REQUESTS') {
        setError(err.message)
        setSecondsLeft(COOLDOWN_SECONDS)
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể gửi yêu cầu. Vui lòng thử lại.',
        )
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="screen" id="forgot-password">
      <p className="kicker">KHÔI PHỤC TÀI KHOẢN</p>
      <h2>Quên mật khẩu?</h2>

      <p className="sub">
        Nhập email đăng ký tài khoản EduQuiz. Nếu tài khoản hợp lệ, bạn sẽ nhận
        được liên kết đặt lại mật khẩu qua email.
      </p>

      {success && (
        <div className="alert show success" role="status">
          {SUCCESS_MESSAGE}
        </div>
      )}

      {error && (
        <div className="alert show" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div className="field">
          <label htmlFor="forgotEmail">Địa chỉ email</label>

          <input
            id="forgotEmail"
            type="email"
            autoComplete="email"
            placeholder="Nhập email của bạn"
            value={email}
            maxLength={255}
            onChange={(event) => {
              setEmail(event.target.value)
              setError('')
              setSuccess(false)
            }}
            disabled={loading || secondsLeft > 0}
            required
          />
        </div>

        <button
          type="submit"
          className="primary"
          disabled={loading || secondsLeft > 0}
        >
          {loading
            ? 'Đang gửi...'
            : secondsLeft > 0
              ? `Gửi lại sau ${secondsLeft}s`
              : success
                ? 'Gửi lại liên kết'
                : 'Gửi liên kết đặt lại mật khẩu'}
        </button>
      </form>

      {success && (
        <p className="info">
          Liên kết đặt lại mật khẩu có hiệu lực trong 15 phút. Nếu chưa nhận
          được email, hãy kiểm tra cả thư rác.
        </p>
      )}

      <p className="muted-center">
        <Link to="/login">← Quay lại đăng nhập</Link>
      </p>
    </section>
  )
}
