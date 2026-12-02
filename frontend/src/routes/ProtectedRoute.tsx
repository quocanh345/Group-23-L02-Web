import { Navigate, Outlet } from 'react-router'
import { useAuth } from '../context/auth-context'

export default function ProtectedRoute() {
  const { user, initializing, sessionError, retrySession } = useAuth()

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

  if (!user) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}
