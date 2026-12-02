import { Navigate, Outlet } from 'react-router'
import { useAuth } from '../context/auth-context'
import Hero from '../components/Hero'

import '../Auth.css'

export default function AuthLayout() {
  const { user, initializing, sessionError, retrySession, alert } = useAuth()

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
    return <Navigate to="/subjects" replace />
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
