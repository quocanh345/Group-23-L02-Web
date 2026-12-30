import { useLayoutEffect, useRef, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { CircleAlert, LoaderCircle, Moon, RotateCw, Sun } from 'lucide-react'
import { useAuth } from '../context/auth-context'
import Hero from '../components/Hero'
import { getRedirectPath } from '../utils/redirect'
import { loadAppearance, toggleThemeMode } from '../utils/appearance'
import '../Auth.css'

export default function AuthLayout() {
  const { user, initializing, sessionError, retrySession, alert, clearErrors } =
    useAuth()
  const { pathname, state } = useLocation()
  const previousPath = useRef(pathname)
  const main = useRef<HTMLElement>(null)
  const [theme, setTheme] = useState(() => loadAppearance().theme)
  const dark = theme === 'dark'
  const ThemeIcon = dark ? Sun : Moon
  const themeLabel = dark
    ? 'Chuyển sang giao diện sáng'
    : 'Chuyển sang giao diện tối'

  // Xóa lỗi khi đổi biểu mẫu, kể cả khi người dùng bấm Quay lại.
  // Giữ thông báo hết phiên khi vừa được chuyển đến trang đăng nhập.
  useLayoutEffect(() => {
    if (previousPath.current === pathname) return
    previousPath.current = pathname
    clearErrors()
    main.current?.focus()
  }, [pathname, clearErrors])

  if (user) return <Navigate to={getRedirectPath(state)} replace />

  return (
    <div className="auth-layout">
      <Hero />
      <button
        type="button"
        className="auth-theme"
        aria-label={themeLabel}
        title={themeLabel}
        onClick={() => setTheme(toggleThemeMode().theme)}
      >
        <ThemeIcon size={20} aria-hidden="true" />
      </button>
      <main ref={main} className="auth-main" tabIndex={-1}>
        <div className="auth-content">
          {initializing ? (
            <div className="auth-session" role="status">
              <LoaderCircle className="ux-spin" size={22} aria-hidden="true" />
              Đang kiểm tra phiên đăng nhập…
            </div>
          ) : sessionError ? (
            <section className="screen">
              <h1>Không thể kết nối</h1>
              <p className="sub" role="alert">
                {sessionError}. Hãy kiểm tra kết nối rồi thử lại.
              </p>
              <button
                type="button"
                className="ui-button ui-button-primary"
                onClick={retrySession}
              >
                <RotateCw size={18} aria-hidden="true" />
                Thử lại
              </button>
            </section>
          ) : (
            <>
              {alert && (
                <div className="alert" role="alert">
                  <CircleAlert size={19} aria-hidden="true" />
                  {alert}
                </div>
              )}
              <Outlet />
            </>
          )}
        </div>
      </main>
    </div>
  )
}
