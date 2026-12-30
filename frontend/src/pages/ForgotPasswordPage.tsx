import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, Mail, MailCheck } from 'lucide-react'
import { Link } from 'react-router'
import { authApi } from '../api/auth'
import { ApiError } from '../api/client'
import AuthForm from '../components/AuthForm'
import FormField from '../components/FormField'
import { isValidEmail, normalizeEmail } from '../utils/auth'

const COOLDOWN_SECONDS = 60

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [error, setError] = useState('')
  const [emailError, setEmailError] = useState('')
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

    const normalizedEmail = normalizeEmail(email)
    if (!isValidEmail(normalizedEmail)) {
      setEmailError('Vui lòng nhập địa chỉ email hợp lệ.')
      return
    }

    setLoading(true)
    setError('')
    setSuccess(false)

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
      <h1>Quên mật khẩu?</h1>
      <p className="sub">
        Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.
      </p>

      {success && (
        <div className="alert success" role="status">
          <MailCheck size={20} aria-hidden="true" />
          <span>
            Nếu email đã đăng ký, bạn sẽ nhận được liên kết có hiệu lực trong 15
            phút. Hãy kiểm tra cả thư rác.
          </span>
        </div>
      )}

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <AuthForm
        onSubmit={handleSubmit}
        loading={loading}
        disabled={secondsLeft > 0}
        busyLabel="Đang gửi…"
        label={
          secondsLeft > 0
            ? `Gửi lại sau ${secondsLeft} giây`
            : success
              ? 'Gửi lại liên kết'
              : 'Gửi liên kết đặt lại mật khẩu'
        }
      >
        <FormField
          id="forgotEmail"
          label="Email"
          icon={Mail}
          type="email"
          autoComplete="email"
          placeholder="Nhập email của bạn"
          value={email}
          maxLength={255}
          onChange={(value) => {
            setEmail(value)
            setError('')
            setEmailError('')
            setSuccess(false)
          }}
          error={emailError}
          disabled={loading || secondsLeft > 0}
        />
      </AuthForm>

      <p className="muted-center">
        <Link to="/login" inert={loading}>
          <ArrowLeft size={16} aria-hidden="true" />
          Quay lại đăng nhập
        </Link>
      </p>
    </section>
  )
}
