import { Link } from 'react-router'
import { useAuth } from '../context/AuthContext'
import PasswordField from '../components/PasswordField'

export default function SigninPage() {
  const {
    signin,
    loginEmail,
    setLoginEmail,
    loginPassword,
    setLoginPassword,
    loading,
    fieldErrors,
    clearErrors,
  } = useAuth()

  return (
    <section className="screen" id="signin">
      <p className="kicker">CHÀO MỪNG TRỞ LẠI</p>

      <h2>Đăng nhập tài khoản</h2>

      <p className="sub">
        Tiếp tục hành trình học tập cùng EduQuiz.
      </p>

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
            <p className="field-error">
              {fieldErrors.email}
            </p>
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

        <button
          type="submit"
          className="primary"
          disabled={loading}
        >
          {loading ? 'Đang đăng nhập...' : 'Đăng nhập →'}
        </button>
      </form>

      <div className="separator">hoặc</div>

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