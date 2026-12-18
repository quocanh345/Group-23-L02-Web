import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../context/auth-context'
import Hero from '../components/Hero'

import '../Auth.css'

// Trang cần quay lại sau khi đăng nhập (do ProtectedRoute lưu vào state).
// Chỉ nhận đường dẫn nội bộ dạng "/..." để không chuyển ra trang ngoài.
function getRedirectPath(state: unknown) {
  const from = (state as { from?: unknown } | null)?.from

  if (
    typeof from === 'string' &&
    from.startsWith('/') &&
    !from.startsWith('//')
  ) {
    return from
  }

  return '/subjects'
}

export default function AuthLayout() {
  const { user, initializing, sessionError, retrySession, alert } = useAuth()
  const location = useLocation()

  if (initializing) {
    return <p>Đang kiểm tra phiên đăng nhập...</p>
  }

  if (sessionError) {
    return (
      <div>
        <p role="alert">{sessionError}</p>
        <button onClick={retrySession}>Thử lại</button>
      </div>
    )
  }

  if (user) {
    return <Navigate to={getRedirectPath(location.state)} replace />
  }

  return (
    <div className="layout auth-layout">
      <Hero />

      <main className="main">
        <div className="auth-card">
          {alert && (
            <div className="alert show" role="alert">
              {alert}
            </div>
          )}

          <Outlet />

          <div className="footer-mobile">© 2026 EduQuiz</div>
        </div>
      </main>
    </div>
  )
}
