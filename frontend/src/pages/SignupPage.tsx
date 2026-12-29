import { LockKeyhole, Mail, UserRound } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../context/auth-context'
import AuthForm from '../components/AuthForm'
import FormField from '../components/FormField'
import PasswordField from '../components/PasswordField'
import Rule from '../components/Rule'
import GoogleLoginButton from '../components/GoogleLoginButton'
import { getRedirectPath } from '../utils/redirect'
import { getUtf8ByteLength, isValidPassword } from '../utils/auth'

export default function SignupPage() {
  const {
    signup,
    fullName,
    setFullName,
    email,
    setEmail,
    signupPassword,
    setSignupPassword,
    signupConfirm,
    setSignupConfirm,
    loading,
    fieldErrors,
  } = useAuth()
  const location = useLocation()
  const signupPasswordBytes = getUtf8ByteLength(signupPassword)
  return (
    <section className="screen" id="signup">
      <h1>Tạo tài khoản</h1>
      <p className="sub">Đăng ký để tạo đề và lưu tiến độ học tập.</p>
      <AuthForm
        onSubmit={signup}
        loading={loading}
        label="Đăng ký"
        busyLabel="Đang đăng ký…"
      >
        <FormField
          id="signupFullName"
          label="Họ và tên"
          icon={UserRound}
          autoComplete="name"
          maxLength={100}
          placeholder="Nhập họ và tên"
          value={fullName}
          onChange={setFullName}
          disabled={loading}
          error={fieldErrors.fullName}
        />
        <FormField
          id="signupEmail"
          type="email"
          label="Email"
          icon={Mail}
          autoComplete="email"
          placeholder="Nhập email của bạn"
          value={email}
          onChange={setEmail}
          disabled={loading}
          error={fieldErrors.email}
        />
        <PasswordField
          id="signupPassword"
          label="Mật khẩu"
          icon={LockKeyhole}
          value={signupPassword}
          onChange={setSignupPassword}
          placeholder="Tạo mật khẩu"
          autoComplete="new-password"
          disabled={loading}
          error={fieldErrors.password}
          hintId="signup-password-hint"
        />
        {!fieldErrors.password && (
          <div className="check-list" id="signup-password-hint">
            <Rule valid={isValidPassword(signupPassword)}>
              Ít nhất 8 ký tự, tối đa 72 byte
            </Rule>
            <span
              className={`password-byte-count${signupPasswordBytes > 72 ? ' is-invalid' : ''}`}
            >
              {signupPasswordBytes}/72 byte
            </span>
          </div>
        )}
        <PasswordField
          id="signupConfirm"
          label="Xác nhận mật khẩu"
          icon={LockKeyhole}
          value={signupConfirm}
          onChange={setSignupConfirm}
          placeholder="Nhập lại mật khẩu"
          autoComplete="new-password"
          disabled={loading}
          error={fieldErrors.confirmPassword}
        />
        {signupConfirm.length > 0 && !fieldErrors.confirmPassword && (
          <div className="check-list" role="status">
            <Rule valid={signupConfirm === signupPassword}>
              {signupConfirm === signupPassword
                ? 'Mật khẩu trùng khớp'
                : 'Mật khẩu chưa khớp'}
            </Rule>
          </div>
        )}
      </AuthForm>
      <div className="separator">hoặc</div>
      <GoogleLoginButton label="Đăng ký bằng Google" disabled={loading} />
      <p className="muted-center">
        Đã có tài khoản?{' '}
        <Link
          to="/login"
          inert={loading}
          state={{ from: getRedirectPath(location.state) }}
        >
          Đăng nhập
        </Link>
      </p>
    </section>
  )
}
