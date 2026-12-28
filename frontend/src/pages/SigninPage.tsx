import { Link, useLocation, useSearchParams } from 'react-router'
import { useAuth } from '../context/auth-context'
import PasswordField from '../components/PasswordField'
import GoogleLoginButton from '../components/GoogleLoginButton'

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
    clearErrors,
  } = useAuth()

  const [searchParams] = useSearchParams()
  const location = useLocation()
  const resetSuccess =
    (location.state as { passwordResetSuccess?: boolean } | null)
      ?.passwordResetSuccess === true
  const oauthError = searchParams.get('oauthError')

  // Đã có thông báo khác (ví dụ sai mật khẩu) thì không hiện thêm lỗi Google
  const oauthMessage =
    oauthError && !alert
      ? (OAUTH_ERRORS[oauthError] ?? OAUTH_ERRORS.failed)
      : null

  return (
    <section className="screen" id="signin">
      <p className="kicker">CHÀO MỪNG TRỞ LẠI</p>

      <h2>Đăng nhập tài khoản</h2>

      <p className="sub">Tiếp tục hành trình học tập cùng EduQuiz.</p>

      {oauthMessage && (
        <div className="alert show" role="alert">
          {oauthMessage}
        </div>
      )}

      {resetSuccess && (
        <div className="alert show success" role="status">
          Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới.
        </div>
      )}

      <form onSubmit={signin} noValidate>
        <div className="field">
          <label htmlFor="loginEmail">Email</label>

          <input
            id="loginEmail"
            type="email"
            autoComplete="email"
            placeholder="Nhập email của bạn"
            value={loginEmail}
            onChange={(e) => setLoginEmail(e.target.value)}
            disabled={loading}
            required
          />

          {fieldErrors.email && (
            <p className="field-error">{fieldErrors.email}</p>
          )}
        </div>

        <PasswordField
          id="loginPassword"
          label="Mật khẩu"
          value={loginPassword}
          onChange={setLoginPassword}
          placeholder="Nhập mật khẩu"
          autoComplete="current-password"
          disabled={loading}
          error={fieldErrors.password}
        />

        <div className="forgot-row">
          <Link to="/forgot-password" onClick={clearErrors}>
            Quên mật khẩu?
          </Link>
        </div>

        <button type="submit" className="primary" disabled={loading}>
          {loading ? 'Đang đăng nhập...' : 'Đăng nhập →'}
        </button>
      </form>

      <div className="separator">hoặc</div>

      <GoogleLoginButton label="Đăng nhập bằng Google" disabled={loading} />

      <p className="muted-center">
        Chưa có tài khoản?{' '}
        {!loading && (
          <Link to="/register" onClick={clearErrors}>
            Tạo tài khoản mới
          </Link>
        )}
      </p>
    </section>
  )
}
