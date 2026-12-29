import { LockKeyhole, Mail } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useAuth } from '../context/auth-context'
import AuthForm from '../components/AuthForm'
import FormField from '../components/FormField'
import PasswordField from '../components/PasswordField'
import GoogleLoginButton from '../components/GoogleLoginButton'
import { getRedirectPath } from '../utils/redirect'

// Backend chuyển về /login?oauthError=<mã> khi đăng nhập Google thất bại
const OAUTH_ERRORS: Record<string, string> = {
  not_configured: 'Đăng nhập bằng Google chưa được bật trên máy chủ này.',
  cancelled: 'Bạn đã hủy đăng nhập bằng Google.',
  invalid_state: 'Phiên đăng nhập Google đã hết hạn. Vui lòng thử lại.',
  email_unverified: 'Email Google của bạn chưa được xác minh.',
  account_conflict: 'Email này đã liên kết với một tài khoản Google khác.',
  account_locked: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
  failed: 'Không đăng nhập được bằng Google. Vui lòng thử lại.',
}

export default function SigninPage() {
  const {
    signin,
    loginEmail,
    setLoginEmail,
    loginPassword,
    setLoginPassword,
    loading,
    fieldErrors,
    alert,
  } = useAuth()

  const [searchParams] = useSearchParams()
  const location = useLocation()
  const resetSuccess =
    (location.state as { passwordResetSuccess?: boolean } | null)
      ?.passwordResetSuccess === true
  const oauthError = searchParams.get('oauthError')
  const oauthMessage =
    oauthError && !alert
      ? (OAUTH_ERRORS[oauthError] ?? OAUTH_ERRORS.failed)
      : null

  return (
    <section className="screen" id="signin">
      <h1>Chào mừng trở lại!</h1>
      <p className="sub">Đăng nhập để tiếp tục học cùng EduQuiz.</p>

      {oauthMessage && (
        <div className="alert" role="alert">
          {oauthMessage}
        </div>
      )}

      {resetSuccess && !alert && (
        <div className="alert success" role="status">
          Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.
        </div>
      )}

      <AuthForm
        onSubmit={signin}
        loading={loading}
        label="Đăng nhập"
        busyLabel="Đang đăng nhập…"
      >
        <FormField
          id="loginEmail"
          type="email"
          label="Email"
          icon={Mail}
          autoComplete="username"
          placeholder="Nhập email của bạn"
          value={loginEmail}
          onChange={setLoginEmail}
          disabled={loading}
          error={fieldErrors.email}
        />
        <PasswordField
          id="loginPassword"
          label="Mật khẩu"
          icon={LockKeyhole}
          value={loginPassword}
          onChange={setLoginPassword}
          placeholder="Nhập mật khẩu"
          autoComplete="current-password"
          disabled={loading}
          error={fieldErrors.password}
          labelAction={
            <Link to="/forgot-password" inert={loading}>
              Quên mật khẩu?
            </Link>
          }
        />
      </AuthForm>

      <div className="separator">hoặc</div>
      <GoogleLoginButton label="Đăng nhập bằng Google" disabled={loading} />

      <p className="muted-center">
        Chưa có tài khoản?{' '}
        <Link
          to="/register"
          inert={loading}
          state={{ from: getRedirectPath(location.state) }}
        >
          Đăng ký ngay
        </Link>
      </p>
    </section>
  )
}
